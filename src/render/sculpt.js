// Bespoke organic pixel-sculpting toolkit for PixelCore's native 1:1 SculptGrid.
// Replaces straight capsules & sharp geometric primitives with curved anatomical profiles,
// weighted Gothic cloth drapery, organic curved fur/mane locks, gnarled tapered antlers,
// and hand-directed row-by-row focal pixel sculptures directly on fig.G.tone.
const { sin, cos, round, floor, ceil, max, min, abs, hypot, PI } = Math

const MAX_POLY = 64
const SU = new Float64Array(MAX_POLY)
const SV = new Float64Array(MAX_POLY)
const PT_S = new Float64Array(2)
const RIM_SET = new Uint8Array(32)
const SCR_PTS = Array.from({ length: 16 }, () => [0, 0, 0, 0])
const SCR_PTS2 = Array.from({ length: 16 }, () => [0, 0, 0, 0])
const SCR_PTS3 = Array.from({ length: 16 }, () => [0, 0, 0, 0])
const DRAPE_TU = new Float64Array(13), DRAPE_TV = new Float64Array(13)
const DRAPE_BU = new Float64Array(13), DRAPE_BV = new Float64Array(13)
const FOLD_PTS = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
let PAINTED_BUF = new Int16Array(4096)

function splineRibbonN(fig, pts, n, part, stepsPerSeg = 4) {
  if (n < 2) return
  let prevLU = 0, prevLV = 0, prevRU = 0, prevRV = 0, hasPrev = false
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[min(n - 1, i + 2)]
    const p00 = p0[0], p01 = p0[1], p10 = p1[0], p11 = p1[1], p20 = p2[0], p21 = p2[1], p30 = p3[0], p31 = p3[1]
    const w1L = p1[2], w1R = p1[3] ?? w1L, dwL = p2[2] - w1L, dwR = (p2[3] ?? p2[2]) - w1R
    const c1x = -p00 + p20, c2x = 2 * p00 - 5 * p10 + 4 * p20 - p30, c3x = -p00 + 3 * p10 - 3 * p20 + p30
    const c1y = -p01 + p21, c2y = 2 * p01 - 5 * p11 + 4 * p21 - p31, c3y = -p01 + 3 * p11 - 3 * p21 + p31
    for (let s = 0; s <= stepsPerSeg; s++) {
      if (i > 0 && s === 0) continue
      const t = s / stepsPerSeg, t2 = t * t, t3 = t2 * t
      const u = 0.5 * (2 * p10 + c1x * t + c2x * t2 + c3x * t3)
      const v = 0.5 * (2 * p11 + c1y * t + c2y * t2 + c3y * t3)
      const du = 0.5 * (c1x + 2 * c2x * t + 3 * c3x * t2)
      const dv = 0.5 * (c1y + 2 * c2y * t + 3 * c3y * t2)
      const dl = hypot(du, dv) || 1
      const nx = -dv / dl, ny = du / dl
      const wL = w1L + dwL * t, wR = w1R + dwR * t
      const lu = u + nx * wL, lv = v + ny * wL
      const ru = u - nx * wR, rv = v - ny * wR
      if (hasPrev) {
        SU[0] = prevLU; SV[0] = prevLV
        SU[1] = lu; SV[1] = lv
        SU[2] = ru; SV[2] = rv
        SU[3] = prevRU; SV[3] = prevRV
        fig.poly(SU, SV, 4, part)
      }
      prevLU = lu; prevLV = lv; prevRU = ru; prevRV = rv; hasPrev = true
    }
  }
}

export function splineRibbon(fig, pts, part, stepsPerSeg = 4) {
  splineRibbonN(fig, pts, pts.length, part, stepsPerSeg)
}

export function curvedMuscle(fig, pts, basePart, litPart = 0, shadePart = 0, steps = 4, n = pts.length) {
  splineRibbonN(fig, pts, n, basePart, steps)
  if (litPart) {
    for (let i = 0; i < n; i++) {
      const p = pts[i], dst = SCR_PTS2[i], wL = p[2]
      dst[0] = p[0]; dst[1] = p[1]; dst[2] = wL * 0.92; dst[3] = -wL * 0.12
    }
    splineRibbonN(fig, SCR_PTS2, n, litPart, steps)
  }
  if (shadePart) {
    for (let i = 0; i < n; i++) {
      const p = pts[i], dst = SCR_PTS2[i], wR = p[3] ?? p[2]
      dst[0] = p[0]; dst[1] = p[1]; dst[2] = -wR * 0.18; dst[3] = wR * 0.94
    }
    splineRibbonN(fig, SCR_PTS2, n, shadePart, steps)
  }
}

export function limbSegment(fig, ax, ay, bx, by, profile, part, litPart = 0, shadePart = 0) {
  const dx = bx - ax, dy = by - ay, dl = hypot(dx, dy) || 1
  const nx = -dy / dl, ny = dx / dl
  const n = profile.length
  for (let i = 0; i < n; i++) {
    const pr = profile[i], t = pr[0], off = pr[3] || 0, dst = SCR_PTS[i]
    dst[0] = ax + dx * t + nx * off
    dst[1] = ay + dy * t + ny * off
    dst[2] = pr[1]; dst[3] = pr[2]
  }
  curvedMuscle(fig, SCR_PTS, part, litPart, shadePart, 3, n)
  const r0 = (profile[0][1] + profile[0][2]) * 0.5
  if (r0 >= 1.2) fig.ellipse(ax, ay, r0, r0, part)
}

export function furLock(fig, u0, v0, dirAng, len, width, curl, mainPart, litPart = 0, darkPart = 0) {
  const steps = 6, n = 7
  let u = u0, v = v0, ang = dirAng
  const ds = len / steps
  const leftDir = cos(dirAng) < 0
  for (let i = 0; i <= steps; i++) {
    const q = i / steps
    const w = width * (q < 0.22 ? 0.80 + q * 0.95 : (1 - (q - 0.22) / 0.78) ** 1.18)
    const wTop = max(0.35, w * 0.62), wBot = max(0.35, w * 0.46)
    const dst = SCR_PTS[i]
    dst[0] = u; dst[1] = v; dst[2] = leftDir ? wBot : wTop; dst[3] = leftDir ? wTop : wBot
    u += cos(ang) * ds
    v += sin(ang) * ds
    ang += curl / steps
  }
  if (darkPart) {
    for (let i = 0; i < n; i++) {
      const p = SCR_PTS[i], dst = SCR_PTS2[i]
      dst[0] = p[0]; dst[1] = p[1] - 0.8
      if (leftDir) { dst[2] = p[2] * 1.12; dst[3] = -p[3] * 0.15 }
      else { dst[2] = -p[2] * 0.15; dst[3] = p[3] * 1.12 }
    }
    splineRibbonN(fig, SCR_PTS2, n, darkPart, 2)
  }
  splineRibbonN(fig, SCR_PTS, n, mainPart, 2)
  if (litPart) {
    let ln = 0
    for (let i = 0; i < steps; i++) {
      const fade = 1 - abs(i / steps - 0.36) * 1.35
      if (fade > 0.12) {
        const p = SCR_PTS[i], dst = SCR_PTS3[ln++], mul = 0.82 * min(1, fade + 0.25)
        dst[0] = p[0]; dst[1] = p[1]
        if (leftDir) { dst[2] = -p[3] * 0.12; dst[3] = p[3] * mul }
        else { dst[2] = p[2] * mul; dst[3] = -p[2] * 0.12 }
      }
    }
    if (ln >= 2) splineRibbonN(fig, SCR_PTS3, ln, litPart, 2)
  }
}

function evalCurveInto(arr, q, out, idx) {
  const x = q * (arr.length - 1), i = min(arr.length - 2, floor(x)), f = x - i
  const p0 = arr[max(0, i - 1)], p1 = arr[i], p2 = arr[i + 1], p3 = arr[min(arr.length - 1, i + 2)]
  const f2 = f * f, f3 = f2 * f
  out[idx] = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * f + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * f2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * f3)
  out[idx + 1] = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * f + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * f2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * f3)
}

export function clothDrape(fig, topPts, botPts, parts, foldCount = 3, notchAmp = 0) {
  const segs = 12
  for (let i = 0; i <= segs; i++) {
    const q = i / segs
    evalCurveInto(topPts, q, PT_S, 0); DRAPE_TU[i] = PT_S[0]; DRAPE_TV[i] = PT_S[1]
    evalCurveInto(botPts, q, PT_S, 0); DRAPE_BU[i] = PT_S[0]; DRAPE_BV[i] = PT_S[1]
    if (notchAmp && i > 0 && i < segs && (i % 3 === 1)) {
      DRAPE_BV[i] += notchAmp * (i % 2 ? 1 : 0.65)
    }
  }
  for (let i = 0; i < segs; i++) {
    SU[0] = DRAPE_TU[i]; SV[0] = DRAPE_TV[i]
    SU[1] = DRAPE_TU[i + 1]; SV[1] = DRAPE_TV[i + 1]
    SU[2] = DRAPE_BU[i + 1]; SV[2] = DRAPE_BV[i + 1]
    SU[3] = DRAPE_BU[i]; SV[3] = DRAPE_BV[i]
    fig.poly(SU, SV, 4, parts.base)
  }
  for (let k = 0; k < foldCount; k++) {
    const q = (k + 0.65) / (foldCount + 0.35)
    evalCurveInto(topPts, q, PT_S, 0); const tpu = PT_S[0], tpv = PT_S[1]
    evalCurveInto(botPts, q, PT_S, 0); const bpu = PT_S[0], bpv = PT_S[1]
    const midU = (tpu + bpu) * 0.5 + (k % 2 ? 1.4 : -1.2)
    const midV = (tpv + bpv) * 0.5
    if (parts.dark) {
      FOLD_PTS[0][0] = tpu; FOLD_PTS[0][1] = tpv - 1.5; FOLD_PTS[0][2] = 0.7; FOLD_PTS[0][3] = 0.7
      FOLD_PTS[1][0] = midU; FOLD_PTS[1][1] = midV; FOLD_PTS[1][2] = 1.5; FOLD_PTS[1][3] = 1.3
      FOLD_PTS[2][0] = bpu; FOLD_PTS[2][1] = bpv + 1.0; FOLD_PTS[2][2] = 2.0; FOLD_PTS[2][3] = 1.7
      splineRibbonN(fig, FOLD_PTS, 3, parts.dark, 3)
    }
    if (parts.lit) {
      FOLD_PTS[0][0] = tpu + 1.6; FOLD_PTS[0][1] = tpv - 1.2; FOLD_PTS[0][2] = 0.5; FOLD_PTS[0][3] = 0.5
      FOLD_PTS[1][0] = midU + 2.0; FOLD_PTS[1][1] = midV + 0.5; FOLD_PTS[1][2] = 1.15; FOLD_PTS[1][3] = 0.85
      FOLD_PTS[2][0] = bpu + 2.2; FOLD_PTS[2][1] = bpv + 2.2; FOLD_PTS[2][2] = 1.3; FOLD_PTS[2][3] = 0.85
      splineRibbonN(fig, FOLD_PTS, 3, parts.lit, 3)
    }
  }
  if (parts.trim) {
    for (let i = 0; i <= segs; i++) {
      const dst = SCR_PTS[i]
      dst[0] = DRAPE_BU[i]; dst[1] = DRAPE_BV[i] + 0.9; dst[2] = 0.58; dst[3] = 0.45
    }
    splineRibbonN(fig, SCR_PTS, segs + 1, parts.trim, 2)
  }
}

// =================================================================================================
// HAND-DIRECTED ROW-BY-ROW FOCAL PIXEL SCULPTING DIRECTLY ON fig.G.tone!
// Compiles authored ASCII pixel rows (material ramp steps + seam-aware outlines + silhouette carves)
// and composites them directly into fig.G.tone AFTER classify(), before G.emit(1, order).
// Zero lone-px cleanup loss, zero sticker outlines on internal joins, full flash/ghost/death support!
// =================================================================================================

export function compileSculptMask(rows, ox, oy) {
  const h = rows.length
  let w = 0
  for (let y = 0; y < h; y++) if (rows[y].length > w) w = rows[y].length
  const grid = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const line = rows[y]
    for (let x = 0; x < line.length; x++) {
      const ch = line.charCodeAt(x)
      if (ch !== 46 && ch !== 32) grid[y * w + x] = ch
    }
  }
  // Precompute clean Scale2x (EPX) 2x grid for artifact-free rotated head/jaw pitching!
  const w2 = w * 2, h2 = h * 2
  const s2 = new Uint8Array(w2 * h2)
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : grid[y * w + x]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1)
      const i0 = (y * 2) * w2 + x * 2, i1 = i0 + w2
      s2[i0]     = (C === A && C !== D && A !== B) ? A : P
      s2[i0 + 1] = (A === B && A !== C && B !== D) ? B : P
      s2[i1]     = (D === C && D !== B && C !== A) ? C : P
      s2[i1 + 1] = (B === D && B !== A && D !== C) ? D : P
    }
  }
  return { w, h, ox, oy, grid, s2, w2, h2 }
}

// Build a 128-entry character -> fig.colors tone-key lookup table from a figure's declared parts.
// spec: { 'charString': [partId, [stepIndices]] } plus special flat keys { 'E': [partId, 0] }.
// Reserved control glyphs:
//   'k' -> tone 1 (always write INK)
//   '_' -> -2 (external-only INK outline: writes 1 ONLY where target cell was empty -> zero sticker seams!)
//   '!' -> -3 (carve empty: sets tone = 0, part = 0 for crisp negative-space notches/cavities!)
export function makeToneMap(fig, spec) {
  const map = new Int16Array(128)
  map['k'.charCodeAt(0)] = 1
  map['_'.charCodeAt(0)] = -2
  map['!'.charCodeAt(0)] = -3
  const { key0, steps } = fig.info
  for (const [chars, def] of Object.entries(spec)) {
    const [partId, idxs] = def
    const k0 = key0[partId], maxS = steps[partId] - 1
    if (Array.isArray(idxs)) {
      for (let i = 0; i < chars.length; i++) {
        map[chars.charCodeAt(i)] = k0 + min(maxS, max(0, idxs[i]))
      }
    } else {
      map[chars.charCodeAt(0)] = k0 + min(maxS, max(0, idxs))
    }
  }
  return map
}

function writeTone(G, x, y, code) {
  if (x < 1 || y < 1 || x >= G.w - 1 || y >= G.h - 1) return
  const idx = y * G.w + x
  if (code === -3) { G.tone[idx] = 0; G.part[idx] = 0; return }
  if (code === -2) {
    if (G.tone[idx] === 0) {
      G.tone[idx] = 1
      if (x < G.bb[0]) G.bb[0] = x; if (x > G.bb[2]) G.bb[2] = x
      if (y < G.bb[1]) G.bb[1] = y; if (y > G.bb[3]) G.bb[3] = y
    }
    return
  }
  if (code > 0) {
    G.tone[idx] = code
    if (x < G.bb[0]) G.bb[0] = x; if (x > G.bb[2]) G.bb[2] = x
    if (y < G.bb[1]) G.bb[1] = y; if (y > G.bb[3]) G.bb[3] = y
  }
}

// Stamp a compiled 1:1 row-sculpted mask directly onto fig.G.tone at rest anchor (u, v)!
// When |rot| < 0.035 and scale === 1, copies exact 1:1 native integer pixels with ZERO resampling.
// When rotated or scaled (e.g. roaring tilted skull or growing beast), uses EPX Scale2x sampling!
// autoOutline: if true, adds crisp external-only 1px INK pixels on empty 4-neighbors around painted cells.
export function paintMask(fig, mask, tmap, u, v, rot = 0, scale = 1, autoOutline = true) {
  const G = fig.G
  fig.at(u, v, PT_S)
  const ax = round(G.ox + PT_S[0]), ay = round(G.oy + PT_S[1])
  const dir = fig.facing < 0 ? -1 : 1
  const w = mask.w, h = mask.h
  let pLen = 0
  const pushPainted = (gx, gy) => {
    if (pLen + 2 > PAINTED_BUF.length) {
      const nb = new Int16Array(PAINTED_BUF.length * 2)
      nb.set(PAINTED_BUF); PAINTED_BUF = nb
    }
    PAINTED_BUF[pLen++] = gx; PAINTED_BUF[pLen++] = gy
  }

  if (abs(rot) < 0.035 && abs(scale - 1) < 0.02) {
    const grid = mask.grid
    for (let j = 0; j < h; j++) {
      const gy = ay + (j - mask.oy)
      const row = j * w
      for (let i = 0; i < w; i++) {
        const ch = grid[row + i]
        if (!ch) continue
        const code = tmap[ch]
        if (!code) continue
        const gx = ax + dir * (i - mask.ox)
        writeTone(G, gx, gy, code)
        if (autoOutline && code > 1) pushPainted(gx, gy)
      }
    }
  } else {
    const s2 = mask.s2, w2 = mask.w2, h2 = mask.h2
    const ox2 = mask.ox * 2 + 0.5, oy2 = mask.oy * 2 + 0.5
    const a = rot, ca = cos(a), sa = sin(a), invS = 1 / scale
    const c0u = -mask.ox * scale, c1u = (w - mask.ox) * scale
    const c0v = mask.oy * scale, c1v = -(h - mask.oy) * scale
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9
    for (let ci = 0; ci < 4; ci++) {
      const lu = (ci & 1) ? c1u : c0u, lv = (ci & 2) ? c1v : c0v
      const sx = dir * (lu * ca - lv * sa)
      const sy = -(lu * sa + lv * ca)
      if (sx < minX) minX = sx; if (sx > maxX) maxX = sx
      if (sy < minY) minY = sy; if (sy > maxY) maxY = sy
    }
    const x0 = floor(minX) - 1, x1 = ceil(maxX) + 1
    const y0 = floor(minY) - 1, y1 = ceil(maxY) + 1
    for (let dy = y0; dy <= y1; dy++) {
      const sy = dy + 0.5
      for (let dx = x0; dx <= x1; dx++) {
        const sx = (dx + 0.5) * dir
        const lu = (sx * ca - sy * sa) * invS
        const lv = (-sx * sa - sy * ca) * invS
        const u2 = floor(ox2 + lu * 2)
        const v2 = floor(oy2 - lv * 2)
        if (u2 < 0 || v2 < 0 || u2 >= w2 || v2 >= h2) continue
        const ch = s2[v2 * w2 + u2]
        if (!ch) continue
        const code = tmap[ch]
        if (!code) continue
        const gx = ax + dx, gy = ay + dy
        writeTone(G, gx, gy, code)
        if (autoOutline && code > 1) pushPainted(gx, gy)
      }
    }
  }

  if (autoOutline) {
    for (let k = 0; k < pLen; k += 2) {
      const gx = PAINTED_BUF[k], gy = PAINTED_BUF[k + 1]
      writeTone(G, gx - 1, gy, -2)
      writeTone(G, gx + 1, gy, -2)
      writeTone(G, gx, gy - 1, -2)
      writeTone(G, gx, gy + 1, -2)
    }
  }
}

// Hand-paint a direct 1:1 connected highlight cluster, shadow crease, or stepped rim pixel run
// onto fig.G.tone in rest coordinates (u, v) — never eaten by classify()'s lone-px cleanup!
export function paintRun(fig, u0, v0, u1, v1, toneKey, onlyFilled = true) {
  const G = fig.G
  fig.at(u0, v0, PT_S); let x0 = round(G.ox + PT_S[0]), y0 = round(G.oy + PT_S[1])
  fig.at(u1, v1, PT_S); const x1 = round(G.ox + PT_S[0]), y1 = round(G.oy + PT_S[1])
  const dx = abs(x1 - x0), dy = -abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
  let err = dx + dy
  for (let g = 0; g < 160; g++) {
    if (x0 > 0 && y0 > 0 && x0 < G.w - 1 && y0 < G.h - 1) {
      const idx = y0 * G.w + x0
      if (!onlyFilled || G.tone[idx] > 1) {
        G.tone[idx] = toneKey
        if (x0 < G.bb[0]) G.bb[0] = x0; if (x0 > G.bb[2]) G.bb[2] = x0
        if (y0 < G.bb[1]) G.bb[1] = y0; if (y0 > G.bb[3]) G.bb[3] = y0
      }
    }
    if (x0 === x1 && y0 === y1) break
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x0 += sx }
    if (e2 <= dx) { err += dx; y0 += sy }
  }
}

// Paint a small deliberate connected 2-4px pixel cluster directly on fig.G.tone.
export function paintCluster(fig, u, v, toneKey, w = 2, h = 1, onlyFilled = true) {
  const G = fig.G
  fig.at(u, v, PT_S)
  const cx = round(G.ox + PT_S[0]), cy = round(G.oy + PT_S[1])
  const dir = fig.facing < 0 ? -1 : 1
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const gx = cx + dir * dx, gy = cy + dy
      if (gx < 1 || gy < 1 || gx >= G.w - 1 || gy >= G.h - 1) continue
      const idx = gy * G.w + gx
      if (!onlyFilled || G.tone[idx] > 1) {
        G.tone[idx] = toneKey
        if (gx < G.bb[0]) G.bb[0] = gx; if (gx > G.bb[2]) G.bb[2] = gx
        if (gy < G.bb[1]) G.bb[1] = gy; if (gy > G.bb[3]) G.bb[3] = gy
      }
    }
  }
}

// Subtle reflected-light bounce edge on the SHADOW side of broad organic masses (1px inside the dark outline).
// Gives Blasphemous-style volume to heavy cloaks, thighs, ribcages, and armor without adding speckle!
export function addBounceRim(fig, partIds, bounceKey, stepEvery = 3) {
  const G = fig.G, W = G.w
  if (G.bb[2] < G.bb[0]) return
  const dir = fig.facing < 0 ? -1 : 1
  const sx = -dir, sy = 1
  RIM_SET.fill(0)
  for (let i = 0; i < partIds.length; i++) RIM_SET[partIds[i]] = 1
  for (let y = max(2, G.bb[1]); y <= min(G.h - 3, G.bb[3]); y++) {
    const row = y * W
    for (let x = max(2, G.bb[0]); x <= min(W - 3, G.bb[2]); x++) {
      const idx = row + x
      const p = G.part[idx]
      if (!RIM_SET[p] || G.tone[idx] <= 1) continue
      // Exactly 2px inside the shadow-facing silhouette outline (1px outline at +1, empty at +2):
      const i1 = (y + sy) * W + (x + sx), i2 = (y + sy * 2) * W + (x + sx * 2)
      const iBack = row + (x + sx), iBack2 = row + (x + sx * 2)
      const onRim = (G.tone[i1] === 1 && G.tone[i2] === 0) || (G.tone[iBack] === 1 && G.tone[iBack2] === 0)
      // Break the bounce rim into connected 2-3px stepped clusters (never an unbroken wire!).
      if (onRim && (((x + y * 2) % (stepEvery + 2)) < stepEvery)) {
        G.tone[idx] = bounceKey
      }
    }
  }
}

// Finish figure: run classify(), custom row-sculpted focal masks & pixel retouch directly
// on fig.G.tone, and emit G.list ONCE (zero double emit).
export function finishSculpt(fig, retouchFn) {
  fig.finish(retouchFn)
}
