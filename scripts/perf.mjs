#!/usr/bin/env node
// @ts-check
// Bounded headless-only performance benchmark for Sanguine Vesper.
// Profiles CPU fixed-timestep simulation (60 Hz) and actual WebGL2 rendering frame times.
// Never opens a visible browser window (uses chrome-headless-shell or --headless=new).

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const CWD = process.cwd();
const DEFAULT_URL = process.env.SV_URL || 'http://localhost:8659';

function rootHash(dir) {
  let real = path.resolve(dir);
  try { real = fs.realpathSync(real); } catch {}
  return crypto.createHash('sha256').update(real).digest('hex');
}

function statsOf(arr) {
  if (!arr.length) return { n: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0, min: 0 };
  const s = Float64Array.from(arr).sort();
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += s[i];
  const pct = (p) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
  const r = (v) => Math.round(v * 1000) / 1000;
  return {
    n: s.length,
    mean: r(sum / s.length),
    p50: r(pct(0.5)),
    p95: r(pct(0.95)),
    p99: r(pct(0.99)),
    max: r(s[s.length - 1]),
    min: r(s[0]),
  };
}

function findHeadlessBrowser() {
  // Strongly prefer chrome-headless-shell (cannot open a visible UI window).
  const msCache = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (fs.existsSync(msCache)) {
    const dirs = fs.readdirSync(msCache)
      .filter((d) => d.startsWith('chromium_headless_shell-'))
      .sort()
      .reverse();
    for (const d of dirs) {
      const bin = path.join(msCache, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      if (fs.existsSync(bin)) return { bin, isShell: true };
    }
  }
  const cands = [
    process.env.CHROME,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const bin of cands) {
    if (bin && fs.existsSync(bin)) return { bin, isShell: false };
  }
  throw new Error('No headless Chromium/Chrome binary found');
}

async function checkServer(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/__pixelcore_serve`, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      const info = await res.json();
      const expected = rootHash(CWD);
      if (info.rootHash === expected) return { url: baseUrl, ownServer: null };
      throw new Error(`Port ${baseUrl} serves a different root (${info.rootHash} != ${expected})`);
    }
  } catch (e) {
    if (String(e.message || '').includes('different root')) throw e;
  }
  const res = await fetch(`${baseUrl}/index.html`, { signal: AbortSignal.timeout(2000) }).catch(() => null);
  if (res && res.ok) return { url: baseUrl, ownServer: null };
  throw new Error(`Live server not reachable at ${baseUrl}`);
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.errors = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else p.resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params?.exceptionDetails;
        this.errors.push(d?.exception?.description || d?.text || 'exception');
      } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
        this.errors.push(msg.params.entry.text);
      }
    });
  }
  send(method, params = {}, timeoutMs = 30000) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout (${timeoutMs}ms): ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(t); resolve(v); },
        reject: (e) => { clearTimeout(t); reject(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression, timeoutMs = 45000) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    }, timeoutMs);
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Eval error');
    }
    return res.result?.value;
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchHeadless({ gpu = 'hw', uncapped = false, width = 1024, height = 576 } = {}) {
  const { bin, isShell } = findHeadlessBrowser();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-perf-'));
  const gpuFlags = gpu === 'vulkan'
    ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-gpu-rasterization']
    : gpu === 'hw'
      ? ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-gpu-rasterization']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
  const args = [
    ...(isShell ? ['--headless', '--no-sandbox'] : ['--headless=new']),
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-hang-monitor',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
    '--hide-scrollbars',
    '--force-color-profile=srgb',
    '--force-device-scale-factor=1',
    '--enable-precise-memory-info',
    ...(uncapped ? ['--disable-frame-rate-limit'] : []),
    ...gpuFlags,
    'about:blank',
  ];

  const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Browser launch timeout. stderr: ${stderr.slice(-500)}`)), 15000);
    const onData = (buf) => {
      const s = String(buf);
      stderr += s;
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    };
    proc.stderr.on('data', onData);
    proc.stdout.on('data', onData);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Browser exited early (${code}). stderr: ${stderr.slice(-500)}`));
    });
  });

  const cleanup = () => {
    try { proc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };
  process.once('exit', cleanup);

  try {
    const port = new URL(wsUrl).port;
    let target = null;
    for (let i = 0; i < 40; i++) {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (target) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    if (!target) throw new Error('No page target found');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    const cdp = new CDP(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: false,
    });
    return { bin, isShell, gpu, cdp, close: () => { cdp.close(); cleanup(); } };
  } catch (e) {
    cleanup();
    throw e;
  }
}

async function openReady(cdp, url, timeoutMs = 30000) {
  await cdp.send('Page.navigate', { url });
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try {
      const state = await cdp.eval(`(() => {
        const px = window.__px;
        if (!px) return 'none';
        return px.ready ? 'ready' : 'wait';
      })()`, 5000);
      if (state === 'ready') return;
    } catch {}
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for __px.ready on ${url}. Errors: ${cdp.errors.join('; ')}`);
}

async function runNodeCpuBench() {
  // Pure CPU fixed-60Hz simulation & stage tick/scene benchmark in Node (no DOM/WebGL).
  globalThis.__PX_NODE_RUN__ = true;
  const { bake, lighting, W, H, END } = await import('../src/world/city.js');
  const { Hunt, blank } = await import('../src/game/hunt.js');
  const { Stage } = await import('../src/render/stage.js');
  const { pilot } = await import('../src/game/pilot.js');
  const { createEvents } = await import('../engine/core/events.js');
  const { createNullRenderer } = await import('../engine/app/headless.js');
  const { Batch } = await import('../engine/gfx/batch.js');
  const { FxBatch } = await import('../engine/gfx/passes/fx.js');

  const tBake0 = performance.now();
  const env = lighting(false);
  const world = bake(false);
  const bakeMs = performance.now() - tBake0;

  const map = world.buffers.surface;
  const solid = new Uint8Array(map.w * map.h);
  for (let i = 0; i < solid.length; i++) solid[i] = +(map.albedo[i * 4 + 3] >= 128);

  const events = createEvents();
  const renderer = createNullRenderer(W, H);
  // Swap null batch/fx with real CPU Batch & FxBatch so JS packing cost is measured accurately!
  const realBatch = new Batch();
  const realFx = new FxBatch();
  renderer.batch = realBatch;
  renderer.fx = realFx;
  renderer.setEnvironment(env);

  const stage = new Stage({ events }, env, false, solid);
  const cam = { x: 0, y: 0, shakeX: 0, shakeY: 0 };
  const opts = { reduced: false };
  const game = new Hunt(blank(), (e) => stage.react(e), () => {});

  const track = (snap = false) => {
    const h = game.h, b = game.boss;
    const focusX = h.x + (b ? Math.max(-88, Math.min(88, (b.x - h.x) * 0.37)) : 42);
    const tx = Math.max(0, Math.min(END - W, focusX - W * 0.5));
    const ty = Math.max(0, Math.min(144, h.y - 232));
    cam.x = snap ? tx : cam.x + (tx - cam.x) * 0.103;
    cam.y = snap ? ty : cam.y + (ty - cam.y) * 0.142;
  };
  track(true);

  const huntTimes = [];
  const stageTickTimes = [];
  const sceneSubmitTimes = [];
  const totalCpuTimes = [];
  const batchCounts = [];
  const fxCounts = [];

  // Warmup 120 ticks
  for (let i = 0; i < 120; i++) {
    game.tick(pilot(game));
    track();
    stage.tick(game, cam, opts);
    renderer.begin(cam, i / 60);
    realBatch.clear().resetStyle();
    realFx.clear().resetStyle();
    stage.scene(renderer, game, renderer.camera, opts);
  }

  // Measure 1800 ticks (30 simulated seconds of demo gameplay across Alley -> Crypt/combat)
  const TICKS = 1800;
  for (let i = 0; i < TICKS; i++) {
    const t0 = performance.now();
    game.tick(pilot(game));
    track();
    const t1 = performance.now();
    stage.tick(game, cam, opts);
    const t2 = performance.now();
    renderer.begin(cam, (i + 120) / 60);
    realBatch.clear().resetStyle();
    realFx.clear().resetStyle();
    stage.scene(renderer, game, renderer.camera, opts);
    const t3 = performance.now();

    huntTimes.push(t1 - t0);
    stageTickTimes.push(t2 - t1);
    sceneSubmitTimes.push(t3 - t2);
    totalCpuTimes.push(t3 - t0);
    batchCounts.push(realBatch.count);
    fxCounts.push(realFx.count);
  }

  const zonesSeen = game.zone;
  const heroX = Math.round(game.h.x);
  stage.dispose();
  return {
    bakeMs: Math.round(bakeMs * 100) / 100,
    bakeStages: world.stats?.ms || null,
    ticks: TICKS,
    endZone: zonesSeen,
    endHeroX: heroX,
    huntTickMs: statsOf(huntTimes),
    stageTickMs: statsOf(stageTickTimes),
    sceneSubmitMs: statsOf(sceneSubmitTimes),
    totalCpuMs: statsOf(totalCpuTimes),
    batchInstances: statsOf(batchCounts),
    fxInstances: statsOf(fxCounts),
  };
}

async function profileBrowserScenario(cdp, { name, url, advanceTicks = 0, sampleFrames = 120, runBench = false, benchTiers = ['med'] }) {
  await openReady(cdp, url);

  // Gather WebGL & startup info
  const info = await cdp.eval(`(() => {
    const px = window.__px;
    const r = px.renderer;
    const gl = r.gl;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      software: !!r.caps.software,
      floatTargets: !!r.caps.floatTargets,
      timerExt: !!r.caps.timerExt,
      quality: r.quality,
      autoQuality: r.autoQuality,
      view: [r.width, r.height],
      canvas: [r.canvas.width, r.canvas.height],
      bake: px.bake(),
      stats: px.stats(),
      state: px.state(),
    };
  })()`);

  if (advanceTicks > 0) {
    // Advance deterministically in chunks to reach combat/later zones without blocking CDP timeout
    await cdp.eval(`(async () => {
      const px = window.__px;
      px.pause(true);
      const total = ${advanceTicks};
      const chunk = 120;
      for (let done = 0; done < total; done += chunk) {
        const n = Math.min(chunk, total - done);
        px.step(n);
        await new Promise((r) => setTimeout(r, 0));
      }
      px.pause(false);
    })()`, 60000);
  }

  // Profile live 60Hz loop (update + render CPU time, rAF deltas, per-pass submitMs, counts, heap)
  const live = await cdp.eval(`(async () => {
    const px = window.__px;
    const app = px.app;
    const r = px.renderer;
    const loop = app.loop;
    const scene = app.scene;

    // Wait for lightPending/skyPending to settle first
    const waitStart = performance.now();
    while ((r.lightPending || r.skyPending) && performance.now() - waitStart < 5000) {
      await new Promise((res) => requestAnimationFrame(res));
    }

    r.setProfile(true, 1);

    // Instrument scene.update and scene.render without modifying source files
    const origUpdate = scene.update.bind(scene);
    const origRender = scene.render.bind(scene);
    const origEnd = r.end.bind(r);
    const updateMs = [];
    const renderSceneMs = [];
    const renderEndMs = [];
    const frameTotalMs = [];
    const rafDtMs = [];
    const passSums = { gbuffer: 0, extract: 0, sun: 0, gi: 0, shafts: 0, composite: 0, fx: 0, bloom: 0, lut: 0, ui: 0, present: 0, total: 0 };
    const passSamples = { gbuffer: [], extract: [], sun: [], gi: [], shafts: [], composite: [], fx: [], bloom: [], lut: [], ui: [], present: [], total: [] };
    const counts = { drawCalls: [], batch: [], fx: [], ui: [], lights: [], points: [], pointCandidates: [], steps: [] };

    let curUpdate = 0;
    let curScene = 0;
    let curEnd = 0;
    let sampleCount = 0;
    let giStaticCount = 0;
    let giEmptyCount = 0;
    const droppedBefore = loop.stats.droppedMs;
    const heapBefore = performance.memory ? performance.memory.usedJSHeapSize : 0;

    scene.update = (dt, a) => {
      const t0 = performance.now();
      origUpdate(dt, a);
      curUpdate += performance.now() - t0;
    };
    scene.render = (ren, alpha, a) => {
      const t0 = performance.now();
      origRender(ren, alpha, a);
      curScene += performance.now() - t0;
    };
    r.end = () => {
      const t0 = performance.now();
      origEnd();
      curEnd += performance.now() - t0;
    };

    const targetFrames = ${sampleFrames};
    let lastT = performance.now();
    // Warmup 15 frames
    for (let i = 0; i < 15; i++) {
      await new Promise((res) => requestAnimationFrame(res));
      curUpdate = 0; curScene = 0; curEnd = 0;
      lastT = performance.now();
    }

    for (let i = 0; i < targetFrames; i++) {
      await new Promise((res) => requestAnimationFrame(res));
      const now = performance.now();
      rafDtMs.push(now - lastT);
      lastT = now;
      updateMs.push(curUpdate);
      renderSceneMs.push(curScene);
      renderEndMs.push(curEnd);
      frameTotalMs.push(curUpdate + curScene + curEnd);
      curUpdate = 0; curScene = 0; curEnd = 0;

      const st = r.stats;
      const pm = st.passMs;
      for (const k of Object.keys(passSums)) {
        passSums[k] += pm[k] || 0;
        passSamples[k].push(pm[k] || 0);
      }
      counts.drawCalls.push(st.drawCalls);
      counts.batch.push(st.batchInstances);
      counts.fx.push(st.fxInstances);
      counts.ui.push(st.uiInstances);
      counts.lights.push(st.lights);
      counts.points.push(st.points);
      counts.pointCandidates.push(st.pointCandidates);
      counts.steps.push(loop.stats.stepsLastFrame);
      if (st.giSkipped === 'static') giStaticCount++;
      else if (st.giSkipped === 'empty') giEmptyCount++;
      sampleCount++;
    }

    // Restore wrappers
    scene.update = origUpdate;
    scene.render = origRender;
    r.end = origEnd;

    const heapAfter = performance.memory ? performance.memory.usedJSHeapSize : 0;
    const droppedDelta = loop.stats.droppedMs - droppedBefore;

    const passMeans = {};
    for (const k of Object.keys(passSums)) passMeans[k] = Math.round((passSums[k] / sampleCount) * 1000) / 1000;

    return {
      frames: sampleCount,
      qualityAfter: r.quality,
      autoQualityAfter: r.autoQuality,
      stateEnd: px.state(),
      gpuBytes: r.stats.gpuBytes,
      giStaticCount,
      giEmptyCount,
      droppedMs: Math.round(droppedDelta * 100) / 100,
      heapDeltaKB: Math.round((heapAfter - heapBefore) / 1024),
      rafDtMs,
      updateMs,
      renderSceneMs,
      renderEndMs,
      frameTotalMs,
      passMeans,
      passP95: Object.fromEntries(Object.entries(passSamples).map(([k, v]) => {
        const s = v.slice().sort((a, b) => a - b);
        return [k, Math.round(s[Math.floor(0.95 * (s.length - 1))] * 1000) / 1000];
      })),
      counts,
    };
  })()`, 60000);

  // Measure actual GPU-synced frame time via renderer.bench() + stepped GPU-synced simulation loop
  let gpuBench = null;
  let gpuSyncedLoop = null;
  if (runBench) {
    const isSoft = info.software;
    const benchFrames = isSoft ? 4 : 24;
    const benchRounds = isSoft ? 1 : 2;
    const loopFrames = isSoft ? 12 : 60;
    const tiers = isSoft ? ['low', 'med'] : benchTiers;

    gpuBench = await cdp.eval(`(() => {
      const px = window.__px;
      const r = px.renderer;
      px.pause(true);
      const prevQ = r.quality;
      const results = {};
      for (const q of ${JSON.stringify(tiers)}) {
        r.setQuality(q);
        // Settle once on this tier (compiles shaders, builds skyMap if needed)
        r.finishLight();
        r.finishSky();
        results[q] = r.bench({ frames: ${benchFrames}, rounds: ${benchRounds} });
      }
      r.setQuality(prevQ);
      return results;
    })()`, 60000);

    // Also measure true end-to-end stepped (1 fixed tick + render + gl.readPixels sync) across active moving frames!
    gpuSyncedLoop = await cdp.eval(`(() => {
      const px = window.__px;
      const r = px.renderer;
      const gl = r.gl;
      px.pause(true);
      r.setQuality('med');
      r.finishLight();
      r.finishSky();
      const pxBuf = new Uint8Array(4);
      const sync = () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pxBuf);
      };
      // Warmup
      for (let i = 0; i < 4; i++) { px.step(1); sync(); }
      const times = [];
      for (let i = 0; i < ${loopFrames}; i++) {
        const t0 = performance.now();
        px.step(1);
        sync();
        times.push(performance.now() - t0);
      }
      return { quality: r.quality, times };
    })()`, 60000);
  }

  return {
    name,
    url,
    advanceTicks,
    gl: {
      vendor: info.vendor,
      renderer: info.renderer,
      software: info.software,
      floatTargets: info.floatTargets,
      timerExt: info.timerExt,
      view: info.view,
      canvas: info.canvas,
      initialQuality: info.quality,
      finalQuality: live.qualityAfter,
      autoQuality: live.autoQualityAfter,
    },
    startup: {
      enterMs: info.stats.enterMs,
      bake: info.bake,
      lightFreezeMs: Math.round((info.stats.lightFreezeMs || 0) * 100) / 100,
      lightFreezeCams: info.stats.lightFreezeCams,
      skyMap: info.stats.skyMap,
      gpuBytesMB: Math.round((live.gpuBytes / (1024 * 1024)) * 100) / 100,
    },
    stateEnd: {
      mode: live.stateEnd.mode,
      zone: live.stateEnd.zone,
      x: Math.round(live.stateEnd.x || 0),
      hp: live.stateEnd.hp,
      boss: live.stateEnd.boss || null,
      phase: live.stateEnd.phase || null,
      effects: live.stateEnd.effects,
    },
    live: {
      frames: live.frames,
      droppedMs: live.droppedMs,
      heapDeltaKB: live.heapDeltaKB,
      giStaticCount: live.giStaticCount,
      giEmptyCount: live.giEmptyCount,
      rafDtMs: statsOf(live.rafDtMs),
      updateMs: statsOf(live.updateMs),
      renderSceneMs: statsOf(live.renderSceneMs),
      renderEndMs: statsOf(live.renderEndMs),
      cpuFrameMs: statsOf(live.frameTotalMs),
      passSubmitMeanMs: live.passMeans,
      passSubmitP95Ms: live.passP95,
      drawCallsMean: statsOf(live.counts.drawCalls).mean,
      batchInstances: statsOf(live.counts.batch),
      fxInstances: statsOf(live.counts.fx),
      uiInstances: statsOf(live.counts.ui),
      lights: statsOf(live.counts.lights),
      points: statsOf(live.counts.points),
      pointCandidates: statsOf(live.counts.pointCandidates),
    },
    gpuBench,
    gpuSyncedSteppedMedMs: gpuSyncedLoop ? statsOf(gpuSyncedLoop.times) : null,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const onlyNode = args.includes('--node-only');
  const uncapped = args.includes('--uncapped');
  const jsonOut = args.includes('--json');

  const report = { timestamp: new Date().toISOString(), nodeVersion: process.version };

  // 1. Node CPU Fixed-Tick Benchmark
  report.nodeCpu = await runNodeCpuBench();

  let browser = null;
  const onSig = () => { if (browser) browser.close(); process.exit(130); };
  process.on('SIGINT', onSig);
  process.on('SIGTERM', onSig);

  // Hard wall-clock bound so benchmark can never hang or leak processes
  const hardTimeout = setTimeout(() => {
    if (browser) browser.close();
    console.error('[perf] Hard timeout (120s) exceeded');
    process.exit(124);
  }, 120000);
  hardTimeout.unref();

  if (!onlyNode) {
    const srv = await checkServer(DEFAULT_URL);
    // Try hardware GPU first; fallback to SwiftShader if WebGL2 fails
    try {
      const log = (msg) => { if (!jsonOut) process.stderr.write(`[perf] ${msg}\n`); };
      for (const mode of ['vulkan', 'hw', 'swiftshader']) {
        log(`Launching headless browser (${mode})...`);
        browser = await launchHeadless({ gpu: mode, uncapped });
        const hasGl2 = await browser.cdp.eval(`!!document.createElement('canvas').getContext('webgl2')`, 10000).catch(() => false);
        if (hasGl2) break;
        log(`WebGL2 unavailable with ${mode}, trying fallback...`);
        browser.close();
        browser = null;
      }
      if (!browser) throw new Error('Could not initialize WebGL2 in headless browser');

      report.browser = { bin: path.basename(browser.bin), isShell: browser.isShell, gpuFlag: browser.gpu, uncapped };
      report.scenarios = [];

      // Scenario 1: Title screen
      log('Profiling title screen...');
      report.scenarios.push(await profileBrowserScenario(browser.cdp, {
        name: 'title',
        url: `${srv.url}/?mute=1`,
        advanceTicks: 0,
        sampleFrames: 60,
        runBench: true,
        benchTiers: ['med'],
      }));

      // Scenario 2: Demo gameplay - Central Alley active combat
      log('Profiling demo-alley-combat...');
      report.scenarios.push(await profileBrowserScenario(browser.cdp, {
        name: 'demo-alley-combat',
        url: `${srv.url}/?demo=1&mute=1`,
        advanceTicks: 180,
        sampleFrames: 90,
        runBench: true,
        benchTiers: ['low', 'med', 'high'],
      }));

      // Scenario 3: Demo gameplay - Deeper route / heavier effects (Crypt / Bridge approach)
      log('Profiling demo-mid-route...');
      report.scenarios.push(await profileBrowserScenario(browser.cdp, {
        name: 'demo-mid-route',
        url: `${srv.url}/?demo=1&mute=1`,
        advanceTicks: 900,
        sampleFrames: 90,
        runBench: true,
        benchTiers: ['med'],
      }));

      report.browserErrors = browser.cdp.errors;
    } finally {
      if (browser) browser.close();
    }
  }

  if (jsonOut) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('=== SANGUINE VESPER PERFORMANCE BENCHMARK ===');
    console.log(`Node ${report.nodeVersion} | Bake: ${report.nodeCpu.bakeMs} ms`);
    if (report.nodeCpu.bakeStages) {
      console.log(`  Bake stages (ms): ${Object.entries(report.nodeCpu.bakeStages).map(([k, v]) => `${k}=${Math.round(v * 10) / 10}`).join(' ')}`);
    }
    console.log('\n[1] Node CPU Fixed-60Hz Benchmark (1800 ticks, real Batch+FxBatch CPU packing):');
    console.log(`  End state: zone=${report.nodeCpu.endZone}, heroX=${report.nodeCpu.endHeroX}`);
    console.log(`  hunt.tick   (ms): mean=${report.nodeCpu.huntTickMs.mean} p95=${report.nodeCpu.huntTickMs.p95} p99=${report.nodeCpu.huntTickMs.p99} max=${report.nodeCpu.huntTickMs.max}`);
    console.log(`  stage.tick  (ms): mean=${report.nodeCpu.stageTickMs.mean} p95=${report.nodeCpu.stageTickMs.p95} p99=${report.nodeCpu.stageTickMs.p99} max=${report.nodeCpu.stageTickMs.max}`);
    console.log(`  stage.scene (ms): mean=${report.nodeCpu.sceneSubmitMs.mean} p95=${report.nodeCpu.sceneSubmitMs.p95} p99=${report.nodeCpu.sceneSubmitMs.p99} max=${report.nodeCpu.sceneSubmitMs.max}`);
    console.log(`  TOTAL CPU   (ms): mean=${report.nodeCpu.totalCpuMs.mean} p95=${report.nodeCpu.totalCpuMs.p95} p99=${report.nodeCpu.totalCpuMs.p99} max=${report.nodeCpu.totalCpuMs.max}`);
    console.log(`  Instances: batch mean=${report.nodeCpu.batchInstances.mean} (max ${report.nodeCpu.batchInstances.max}), fx mean=${report.nodeCpu.fxInstances.mean} (max ${report.nodeCpu.fxInstances.max})`);

    if (report.scenarios) {
      console.log(`\n[2] Headless Browser WebGL2 (${report.browser.bin}, gpu=${report.browser.gpuFlag}, uncapped=${report.browser.uncapped}):`);
      for (const sc of report.scenarios) {
        console.log(`\n--- Scenario: ${sc.name} (zone=${sc.stateEnd.zone} x=${sc.stateEnd.x} boss=${sc.stateEnd.boss || 'none'}) ---`);
        console.log(`  GL: ${sc.gl.renderer} (software=${sc.gl.software}, float=${sc.gl.floatTargets}, timer=${sc.gl.timerExt})`);
        console.log(`  Quality: init=${sc.gl.initialQuality} -> end=${sc.gl.finalQuality} | GPU mem: ${sc.startup.gpuBytesMB} MB | enter=${sc.startup.enterMs}ms | freeze=${sc.startup.lightFreezeMs}ms (${sc.startup.lightFreezeCams} cams)`);
        console.log(`  Live rAF dt (ms): mean=${sc.live.rafDtMs.mean} p50=${sc.live.rafDtMs.p50} p95=${sc.live.rafDtMs.p95} p99=${sc.live.rafDtMs.p99} max=${sc.live.rafDtMs.max} | dropped=${sc.live.droppedMs}ms`);
        console.log(`  Live CPU    (ms): update=${sc.live.updateMs.mean} (p95 ${sc.live.updateMs.p95}) | scene=${sc.live.renderSceneMs.mean} (p95 ${sc.live.renderSceneMs.p95}) | r.end=${sc.live.renderEndMs.mean} (p95 ${sc.live.renderEndMs.p95}) | total=${sc.live.cpuFrameMs.mean} (p95 ${sc.live.cpuFrameMs.p95})`);
        console.log(`  Counts: draws=${sc.live.drawCallsMean} batch=${sc.live.batchInstances.mean} fx=${sc.live.fxInstances.mean} lights=${sc.live.lights.mean} pts=${sc.live.points.mean}/${sc.live.pointCandidates.mean} | heapDelta=${sc.live.heapDeltaKB}KB | giStatic=${sc.live.giStaticCount}/${sc.live.frames}`);
        console.log(`  Pass CPU submit mean (ms): ${Object.entries(sc.live.passSubmitMeanMs).map(([k, v]) => `${k}=${v}`).join(' ')}`);
        if (sc.gpuBench) {
          for (const [q, b] of Object.entries(sc.gpuBench)) {
            console.log(`  GPU bench [${q}] (ms/frame): total=${b.total} base=${b.base} gi=${b.gi} sun=${b.sun} shafts=${b.shafts} bloom=${b.bloom}`);
          }
        }
        if (sc.gpuSyncedSteppedMedMs) {
          const g = sc.gpuSyncedSteppedMedMs;
          console.log(`  End-to-end GPU-synced step+render [med] (ms): mean=${g.mean} p50=${g.p50} p95=${g.p95} max=${g.max}`);
        }
      }
      if (report.browserErrors.length) {
        console.log(`\nBrowser errors (${report.browserErrors.length}):`, report.browserErrors.slice(0, 5));
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
