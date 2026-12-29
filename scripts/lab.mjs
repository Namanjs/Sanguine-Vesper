#!/usr/bin/env node
// Runnable Combat Lab verification & measurement harness for Sanguine Vesper.
// - Runs the full deterministic matrix across every enemy/boss/phase/attack & timed scenario.
// - Optionally runs single-browser headless WebGL2 checks (strictly one chrome-headless-shell
//   at a time, never opens a visible window) with live rAF timing, stutter counts, input
//   responsiveness, boss transformation VFX verification, and screenshots under shots/lab/.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const OUT_DIR = path.resolve('shots/lab')
const DEFAULT_URL = process.env.SV_URL || 'http://localhost:8659'
const args = process.argv.slice(2)
const matrixOnly = args.includes('--matrix-only')
const browserOnly = args.includes('--browser-only')

fs.mkdirSync(OUT_DIR, { recursive: true })

function statsOf(arr) {
  if (!arr.length) return { n: 0, mean: 0, p50: 0, p95: 0, max: 0, min: 0 }
  const s = arr.slice().sort((a, b) => a - b)
  const sum = s.reduce((a, b) => a + b, 0)
  const pct = p => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]
  const r = v => Math.round(v * 100) / 100
  return { n: s.length, mean: r(sum / s.length), p50: r(pct(0.5)), p95: r(pct(0.95)), max: r(s[s.length - 1]), min: r(s[0]) }
}

async function runMatrix() {
  const { CombatLab, LAB_ACTORS, LAB_SCENARIOS } = await import('../src/game/lab.js')
  const lab = new CombatLab()
  const rows = []
  const scenarioIds = LAB_SCENARIOS.map(s => s.id)

  for (const actor of LAB_ACTORS) {
    for (const atk of actor.attacks) {
      lab.selectActor(actor.id, atk.id, true)
      for (const scId of scenarioIds) {
        const res = lab.runScenario(scId, { usePreset: true })
        rows.push(res)
      }
    }
  }

  // Parry window timing sweep on representative parryable attacks across base, variant, and all 3 bosses
  const parrySweepTargets = [
    ['torch', 'sweep'], ['saw', 'combo'], ['dog', 'bite'],
    ['cleric:p1', 'sweep'], ['cleric:p2', 'rampage'],
    ['valen:p1', 'combo'], ['valen:p2', 'rend'],
    ['malakor:p1', 'flail'], ['malakor:p2', 'dive']
  ]
  const parrySweeps = []
  for (const [actorId, atkId] of parrySweepTargets) {
    lab.selectActor(actorId, atkId, true)
    const outcomes = []
    for (let lead = 0; lead <= 18; lead++) {
      const r = lab.runScenario('parry', { lead, usePreset: true })
      outcomes.push({ lead, outcome: r.outcome, hit: r.damageTaken > 0, parryEligibleEver: r.parryEligibleEver })
    }
    const parriedLeads = outcomes.filter(o => o.outcome === 'parried').map(o => o.lead)
    parrySweeps.push({ actor: actorId, attack: atkId, parriedLeads, minLead: parriedLeads.length ? Math.min(...parriedLeads) : null, maxLead: parriedLeads.length ? Math.max(...parriedLeads) : null, count: parriedLeads.length })
  }

  // Aggregate findings
  const nonTransformIdle = rows.filter(r => r.scenario === 'idle' && r.attack !== 'transform')
  const idleMisses = nonTransformIdle.filter(r => r.damageTaken === 0 && r.attack !== 'shot_street')
  const summary = {
    actors: LAB_ACTORS.length,
    attacks: LAB_ACTORS.reduce((n, a) => n + a.attacks.length, 0),
    scenarios: LAB_SCENARIOS.length,
    totalRuns: rows.length,
    baselineConnected: nonTransformIdle.filter(r => r.damageTaken > 0).length,
    baselineTotal: nonTransformIdle.length,
    idleMisses: idleMisses.map(r => ({ actor: r.actor, attack: r.attack, distance: r.distance, outcome: r.outcome })),
    dodgeFwdEvadeRate: (() => {
      const d = rows.filter(r => r.scenario === 'dodge_fwd' && r.attack !== 'transform')
      return `${d.filter(r => r.outcome === 'clean_evade').length}/${d.length}`
    })(),
    deflectRateParryable: (() => {
      const d = rows.filter(r => r.scenario === 'deflect' && r.parryable)
      return `${d.filter(r => r.outcome === 'deflected').length}/${d.length}`
    })(),
    parryRateParryable: (() => {
      const d = rows.filter(r => r.scenario === 'parry' && r.parryable)
      return `${d.filter(r => r.outcome === 'parried').length}/${d.length}`
    })(),
    blockRateMelee: (() => {
      const d = rows.filter(r => r.scenario === 'block' && r.attack !== 'transform' && r.attack !== 'pillars' && r.attack !== 'choir')
      return `${d.filter(r => r.outcome === 'blocked' || r.outcome === 'deflected').length}/${d.length}`
    })(),
    jumpEvadeRate: (() => {
      const d = rows.filter(r => r.scenario === 'jump' && r.attack !== 'transform')
      return `${d.filter(r => r.outcome === 'clean_evade').length}/${d.length}`
    })(),
    crouchEvadeRate: (() => {
      const d = rows.filter(r => r.scenario === 'crouch' && r.attack !== 'transform')
      return `${d.filter(r => r.outcome === 'clean_evade').length}/${d.length}`
    })(),
    hitstopStats: statsOf(nonTransformIdle.filter(r => r.maxFreeze > 0).map(r => r.maxFreeze)),
    parrySweeps
  }

  const report = { timestamp: new Date().toISOString(), summary, rows }
  fs.writeFileSync(path.join(OUT_DIR, 'matrix.json'), JSON.stringify(report, null, 2))
  return report
}

function findHeadlessBrowser() {
  const msCache = path.join(os.homedir(), '.cache', 'ms-playwright')
  if (fs.existsSync(msCache)) {
    const dirs = fs.readdirSync(msCache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse()
    for (const d of dirs) {
      const bin = path.join(msCache, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell')
      if (fs.existsSync(bin)) return { bin, isShell: true }
    }
  }
  for (const bin of [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean)) {
    if (fs.existsSync(bin)) return { bin, isShell: false }
  }
  throw new Error('No headless Chromium binary found')
}

class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = []; this.failedReqs = []
    ws.addEventListener('message', ev => {
      const msg = JSON.parse(String(ev.data))
      if (msg.id) {
        const p = this.pending.get(msg.id); if (!p) return
        this.pending.delete(msg.id)
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)))
        else p.resolve(msg.result)
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params?.exceptionDetails
        this.errors.push(d?.exception?.description || d?.text || 'exception')
      } else if (msg.method === 'Log.entryAdded' && msg.params?.entry?.level === 'error') {
        this.errors.push(msg.params.entry.text)
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        this.errors.push((msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' '))
      } else if (msg.method === 'Network.loadingFailed') {
        this.failedReqs.push(msg.params?.errorText || 'load failed')
      }
    })
  }
  send(method, params = {}, timeoutMs = 30000) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)) }, timeoutMs)
      this.pending.set(id, {
        resolve: v => { clearTimeout(t); resolve(v) },
        reject: e => { clearTimeout(t); reject(e) }
      })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async eval(expression, timeoutMs = 45000) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs)
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Eval error')
    return res.result?.value
  }
  async shot(filename) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' })
    const out = path.join(OUT_DIR, filename)
    fs.writeFileSync(out, Buffer.from(data, 'base64'))
    return out
  }
  close() { try { this.ws.close() } catch {} }
}

async function launchHeadless(gpu = 'vulkan', width = 1280, height = 720) {
  const { bin, isShell } = findHeadlessBrowser()
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-lab-'))
  const gpuFlags = gpu === 'vulkan'
    ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-gpu-rasterization']
    : gpu === 'hw'
      ? ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-gpu-rasterization']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
  const args = [
    ...(isShell ? ['--headless', '--no-sandbox'] : ['--headless=new']),
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    `--window-size=${width},${height}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars',
    '--force-color-profile=srgb', '--force-device-scale-factor=1',
    ...gpuFlags, 'about:blank'
  ]
  const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  let stderr = ''
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Browser launch timeout: ${stderr.slice(-400)}`)), 15000)
    const onData = buf => {
      stderr += String(buf)
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/)
      if (m) { clearTimeout(timer); resolve(m[1]) }
    }
    proc.stderr.on('data', onData); proc.stdout.on('data', onData)
    proc.on('exit', code => { clearTimeout(timer); reject(new Error(`Browser exited ${code}: ${stderr.slice(-400)}`)) })
  })
  const cleanup = () => { try { proc.kill('SIGKILL') } catch {}; try { fs.rmSync(profileDir, { recursive: true, force: true }) } catch {} }
  process.once('exit', cleanup)
  try {
    const port = new URL(wsUrl).port
    let target = null
    for (let i = 0; i < 40; i++) {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      target = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl)
      if (target) break
      await new Promise(r => setTimeout(r, 50))
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }) })
    const cdp = new CDP(ws)
    await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Log.enable'); await cdp.send('Network.enable')
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    return { bin: path.basename(bin), gpu, cdp, close: () => { cdp.close(); cleanup() } }
  } catch (e) { cleanup(); throw e }
}

async function waitReady(cdp, url) {
  await cdp.send('Page.navigate', { url })
  const t0 = Date.now()
  while (Date.now() - t0 < 30000) {
    const ok = await cdp.eval(`Boolean(window.__px?.ready && (window.__svLab || !location.search.includes('lab=1')))`).catch(() => false)
    if (ok) return
    await new Promise(r => setTimeout(r, 60))
  }
  throw new Error(`Timeout waiting for ready on ${url}. Errors: ${cdp.errors.join('; ')}`)
}

async function runBrowserChecks() {
  let browser = null
  for (const mode of ['vulkan', 'hw', 'swiftshader']) {
    try {
      browser = await launchHeadless(mode)
      const hasGl = await browser.cdp.eval(`!!document.createElement('canvas').getContext('webgl2')`).catch(() => false)
      if (hasGl) break
      browser.close(); browser = null
    } catch { if (browser) browser.close(); browser = null }
  }
  if (!browser) throw new Error('Could not initialize WebGL2 in headless browser')

  const { cdp } = browser
  const screenshots = []
  try {
    // 1. Verify ?lab=1 isolation: seed fake campaign save in localStorage, confirm lab never modifies or overwrites it!
    await cdp.send('Page.navigate', { url: `${DEFAULT_URL}/index.html` })
    await new Promise(r => setTimeout(r, 200))
    const sentinel = JSON.stringify({ sentinel: true, echoes: 98765, levels: [3, 2, 1, 0] })
    await cdp.eval(`localStorage.setItem('vesper.hunt.3', ${JSON.stringify(sentinel)})`)

    await waitReady(cdp, `${DEFAULT_URL}/?lab=1&mute=1&actor=cleric:p1&attack=sweep`)
    const glInfo = await cdp.eval(`(() => {
      const r = window.__px.renderer, gl = r.gl
      const dbg = gl.getExtension('WEBGL_debug_renderer_info')
      return {
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        software: !!r.caps.software,
        quality: r.quality,
        glError: gl.getError()
      }
    })()`)

    // Wait a few frames then capture opening lab view with panel + overlay
    await cdp.eval(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
    screenshots.push(await cdp.shot('01-lab-opening.png'))

    // 2. Capture parry window gold-star telegraph + overlay
    await cdp.eval(`(() => {
      const L = window.__svLab
      L.setPaused(true)
      L.selectActor('torch', 'sweep', true)
      L.setWeapon(0, false)
      L.step(28)
      return L.snapshot()
    })()`)
    await cdp.eval(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
    screenshots.push(await cdp.shot('02-parry-window-overlay.png'))

    // 3. Capture active hitbox sweep (Valen P2 Flurry)
    await cdp.eval(`(() => {
      const L = window.__svLab
      L.setPaused(true)
      L.selectActor('valen:p2', 'flurry', true)
      L.step(25)
    })()`)
    await cdp.eval(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
    screenshots.push(await cdp.shot('03-valen-p2-flurry-active.png'))

    // 4. Test all 3 Boss Transformations live in WebGL (proves PI fix visually & zero exceptions!)
    const transforms = []
    for (const bossId of ['cleric:p1', 'valen:p1', 'malakor:p1']) {
      const errBefore = cdp.errors.length
      await cdp.eval(`(() => {
        const L = window.__svLab
        L.setPaused(true)
        L.selectActor(${JSON.stringify(bossId)}, 'transform', true)
        L.step(38)
      })()`)
      await cdp.eval(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
      const shotName = `04-transform-${bossId.split(':')[0]}.png`
      screenshots.push(await cdp.shot(shotName))
      const glErr = await cdp.eval(`window.__px.renderer.gl.getError()`)
      transforms.push({ boss: bossId, newErrors: cdp.errors.slice(errBefore), glError: glErr, screenshot: shotName })
    }

    // 5. Intensive effects live frame timing: Malakor P2 Choir of Ruin (5 pillars + embers + lightning + overlay)
    const measureLive = async (label, actorId, atkId, overlayOn, frames = 90) => {
      await cdp.eval(`(() => {
        const L = window.__svLab
        L.setOverlay(${overlayOn})
        L.setPanelCollapsed(false)
        L.selectActor(${JSON.stringify(actorId)}, ${JSON.stringify(atkId)}, true)
        L.lab.autoRepeat = true
        L.lab.repeatGap = 12
        L.setPaused(false)
        L.resetPerf()
      })()`)
      // Run live rAF sampling
      const sample = await cdp.eval(`(async () => {
        const dts = []
        let last = performance.now()
        // Warmup 10 frames
        for (let i = 0; i < 10; i++) {
          await new Promise(r => requestAnimationFrame(r))
          last = performance.now()
        }
        const L = window.__svLab
        L.resetPerf()
        for (let i = 0; i < ${frames}; i++) {
          await new Promise(r => requestAnimationFrame(r))
          const now = performance.now()
          dts.push(now - last)
          last = now
        }
        const glErr = window.__px.renderer.gl.getError()
        const perf = L.perf()
        const snap = L.snapshot()
        return { dts, glErr, perf, quality: window.__px.renderer.quality, snapEffects: { darts: snap.projectiles.darts.length, waves: snap.projectiles.waves.length, pillars: snap.projectiles.pillars.length, freeze: snap.freeze } }
      })()`)
      const st = statsOf(sample.dts)
      return {
        label, actorId, atkId, overlayOn,
        rafDt: st,
        drops25: sample.dts.filter(d => d > 25).length,
        drops33: sample.dts.filter(d => d > 33.333).length,
        drops50: sample.dts.filter(d => d > 50).length,
        quality: sample.quality,
        glError: sample.glErr,
        effectsSnapshot: sample.snapEffects
      }
    }

    const timingResults = []
    timingResults.push(await measureLive('malakor-choir-overlay-on', 'malakor:p2', 'choir', true, 90))
    // Capture screenshot during Malakor P2 Choir of Ruin active pillars!
    await cdp.eval(`(() => { const L = window.__svLab; L.setPaused(true); L.setOverlay(true); L.selectActor('malakor:p2', 'choir', true); L.step(42) })()`)
    await cdp.eval(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
    screenshots.push(await cdp.shot('05-malakor-choir-pillars.png'))
    timingResults.push(await measureLive('malakor-choir-overlay-off', 'malakor:p2', 'choir', false, 90))
    timingResults.push(await measureLive('cleric-cataclysm-overlay-on', 'cleric:p2', 'cataclysm', true, 90))
    timingResults.push(await measureLive('torch-idle-baseline', 'torch', 'sweep', true, 90))

    // 6. Live input responsiveness via real CDP keydown -> JS queue -> startAction consumption
    await cdp.eval(`(() => {
      const L = window.__svLab
      L.setPaused(false)
      L.setOverlay(true)
      L.setTimeScale(1)
      L.lab.autoRepeat = false
      L.selectActor('torch', 'sweep', false)
      L.reset(false)
      L.resetPerf()
      document.getElementById('view').focus()
    })()`)
    await new Promise(r => setTimeout(r, 80))
    const inputTrials = []
    for (const [code, key] of [['KeyJ', 'j'], ['Space', ' '], ['KeyW', 'w'], ['KeyU', 'u'], ['KeyL', 'l']]) {
      await cdp.eval(`window.__svLab.reset(false)`)
      await new Promise(r => setTimeout(r, 40))
      const t0 = Date.now()
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: 0 })
      await new Promise(r => setTimeout(r, 90))
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: 0 })
      const wallMs = Date.now() - t0
      const info = await cdp.eval(`({ perf: window.__svLab.perf().inputLatency, act: window.__svLab.snapshot().hero.act, last: window.__svLab.snapshot().input.lastConsumed })`)
      inputTrials.push({ code, wallMs, lastConsumed: info.last, act: info.act })
    }

    // 7. Verify localStorage sentinel was NOT altered by ?lab=1
    const afterLS = await cdp.eval(`localStorage.getItem('vesper.hunt.3')`)
    const lsIsolated = afterLS === sentinel

    // 8. Verify normal game (/?play=1&mute=1) loads cleanly with zero errors and no lab overlay
    await waitReady(cdp, `${DEFAULT_URL}/?play=1&mute=1`)
    await cdp.eval(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`)
    const normalCheck = await cdp.eval(`({
      mode: window.__px.state().mode,
      hasLabOverlay: !!document.getElementById('lab-overlay'),
      hasLabPanel: !!document.getElementById('lab-panel'),
      glError: window.__px.renderer.gl.getError()
    })`)

    const report = {
      timestamp: new Date().toISOString(),
      browser: { bin: browser.bin, gpu: browser.gpu },
      glInfo,
      lsIsolated,
      transforms,
      timingResults,
      inputTrials,
      normalCheck,
      screenshots,
      errors: cdp.errors,
      failedRequests: cdp.failedReqs
    }
    fs.writeFileSync(path.join(OUT_DIR, 'browser-report.json'), JSON.stringify(report, null, 2))
    return report
  } finally {
    browser.close()
  }
}

async function main() {
  if (!browserOnly) {
    const m = await runMatrix()
    console.log('=== COMBAT LAB DETERMINISTIC MATRIX ===')
    console.log(`Actors: ${m.summary.actors} | Attacks: ${m.summary.attacks} | Scenarios: ${m.summary.scenarios} | Total runs: ${m.summary.totalRuns}`)
    console.log(`Baseline connected: ${m.summary.baselineConnected}/${m.summary.baselineTotal}`)
    if (m.summary.idleMisses.length) console.log('Baseline misses:', m.summary.idleMisses)
    console.log(`Dodge Fwd evade: ${m.summary.dodgeFwdEvadeRate} | Jump evade: ${m.summary.jumpEvadeRate} | Crouch evade: ${m.summary.crouchEvadeRate}`)
    console.log(`Block (2H): ${m.summary.blockRateMelee} | Deflect (parryable): ${m.summary.deflectRateParryable} | Pistol Parry (parryable): ${m.summary.parryRateParryable}`)
    console.log(`Hitstop freeze ticks: mean=${m.summary.hitstopStats.mean} p50=${m.summary.hitstopStats.p50} max=${m.summary.hitstopStats.max}`)
    console.log('Parry window lead sweeps (ticks before wind):')
    for (const s of m.summary.parrySweeps) {
      console.log(`  ${s.actor}:${s.attack} -> ${s.count} ticks (${s.minLead}..${s.maxLead})`)
    }
  }
  if (!matrixOnly) {
    const b = await runBrowserChecks()
    console.log('\n=== HEADLESS WEBGL2 LAB CHECKS ===')
    console.log(`Browser: ${b.browser.bin} (${b.browser.gpu}) | GL: ${b.glInfo.renderer} (software=${b.glInfo.software})`)
    console.log(`localStorage isolated: ${b.lsIsolated} | Errors: ${b.errors.length} | Failed reqs: ${b.failedRequests.length}`)
    console.log('Boss transforms:', b.transforms.map(t => `${t.boss}(errs=${t.newErrors.length},gl=${t.glError})`).join(', '))
    for (const t of b.timingResults) {
      console.log(`  [${t.label}] rAF dt mean=${t.rafDt.mean}ms p95=${t.rafDt.p95}ms max=${t.rafDt.max}ms drops(>25/33/50)=${t.drops25}/${t.drops33}/${t.drops50} q=${t.quality} gl=${t.glError}`)
    }
    console.log('Input responsiveness trials:')
    for (const t of b.inputTrials) {
      console.log(`  ${t.code} -> act=${t.act} latTicks=${t.lastConsumed?.latencyTicks ?? '—'} queued->consumed=${t.lastConsumed ? (t.lastConsumed.consumedMs - t.lastConsumed.queuedMs).toFixed(1) + 'ms' : '—'}`)
    }
    console.log('Normal game check:', b.normalCheck)
    console.log('Screenshots:', b.screenshots.map(s => path.relative(process.cwd(), s)).join(', '))
  }
}

main().catch(err => { console.error(err); process.exit(1) })
