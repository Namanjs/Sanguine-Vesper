// Keyframed, pose-blended boss animations with planted footsteps and weapon/claw tip tracking.
import {unit, mix, ease, range, sample} from './motion-curves.js'
const {abs, min, max, cos, sin, PI, round} = Math

const swingFoot = [
  [0, -.27, 0], [.21, -.31, 4.5], [.48, -.1, 8],
  [.76, .21, 4.5], [.92, .29, 1.8], [1, .27, 0]
]
function walkFoot(distance, length) {
  const t = ((distance / length) % 1 + 1) % 1
  if (t < .54) return [(.27 - t) * length, 0]
  const [x, y] = sample(swingFoot, (t - .54) / .46)
  return [x * length, y]
}

function attackBeat(f, wind, span) {
  const d = f - wind
  if (d < -5) return 2 * f / max(1, wind - 5)
  if (d < 5) return 3 + d / 5
  return 4 + 2 * (d - 5) / max(1, span - wind - 5)
}

function blendPose(state, p) {
  if (!state.from) return
  const u = ease((state.elapsed + 1) / state.blend)
  if (u >= 1) { state.from = null; return }
  for (const key of Object.keys(p)) {
    if (typeof p[key] === 'number' && typeof state.from[key] === 'number') {
      p[key] = mix(state.from[key], p[key], u)
    }
  }
}

// ---------- FATHER VALEN PHASE 1 (HUMAN DUELIST) ----------
// [beat, crouch, lean, handU_off, handV_drop, wAng, headPitch, stanceExt]
const valenCombo = [
  [0,  1.2,  2.5,  8.5, 13.5,  .68,  0,   0],
  [1,  4.0, -5.5, -2.5,  3.5, 2.05, -.11, -1],
  [2,  3.0, -7.5, -6.5, -2.5, 2.52, -.16,  1],
  [3,  9.2, 13.5, 19.0, 14.5, -.68,  .18,  6],
  [3.6,7.5, 11.0, 14.0, 18.0, -.82,  .15,  5],
  [4.3,9.8,  2.0, -4.0, 19.0, -.45,  .18,  4],
  [4.9,4.2, 12.5, 18.5,  6.5, 1.32, -.12,  7],
  [5.4,2.8,  7.0, 12.0,  9.5, 1.05, -.05,  4],
  [6,  1.2,  2.5,  8.5, 13.5,  .68,  0,   0]
]
const valenSpin = [
  [0,  1.5,  2.0,  1.5, 16.5,  .56,  0,   0],
  [1,  6.5, -6.0, -9.5, 18.0, -1.35, .08, -1],
  [2,  8.5, -8.5,-11.5, 16.5, -1.58, .12,  2],
  [3,  6.8, 15.0, 20.5,  9.0,  1.22, .16,  8],
  [4,  3.5, 10.5, 16.0,  3.5,  1.62, -.12, 6],
  [5,  2.5,  5.0,  7.0, 12.5,  .95,  0,   3],
  [6,  1.5,  2.0,  1.5, 16.5,  .56,  0,   0]
]
const valenOverhead = [
  [0,  1.5,  2.0,  1.5, 16.5,  .56,  0,   0],
  [1,  4.0, -5.5, -4.0,  1.5, 1.95, -.12, -1],
  [2,  2.0, -8.0, -7.5, -7.5, 2.68, -.20,  2],
  [3, 12.5, 15.5, 19.5, 16.5, -.78,  .28,  8],
  [4, 13.0, 15.0, 18.0, 18.0, -.84,  .26,  8],
  [5,  6.5,  7.5,  9.5, 16.5, -.15,  .12,  4],
  [6,  1.5,  2.0,  1.5, 16.5,  .56,  0,   0]
]
const valenShot = [
  [0,  1.2,  2.5,  8.5, 13.5,  .68,  0,   0],
  [1.4,4.2,  5.5, -4.5, 14.5, -.28,  .06,  2],
  [2.6,4.8,  6.0, -6.5, 14.5, -.34,  .08,  3],
  [3.2,6.5, -4.0, -7.5, 15.0, -.42, -.16,  3],
  [4.4,3.5,  1.0,  1.5, 14.2,  .15,  .02,  1],
  [6,  1.2,  2.5,  8.5, 13.5,  .68,  0,   0]
]

function valenP1Pose(e, state, time) {
  const m = e.act || 'idle', f = e.age || 0, a = e.attack
  const speed = state.speed, step = state.travel
  const breath = sin(time * .054 + e.home * .1) * (1 - speed * .8)
  const shoot = m === 'swing' && a?.kind === 'shot'
  const twoHand = e.ext && !shoot && m !== 'change' && m !== 'dead'
  let crouch = 1.2 + speed * 1.8 - breath * .45
  let lean = 2.0 + speed * 3.8
  let handOff = twoHand ? 1.5 : 8.5, handDrop = twoHand ? 16.5 : 13.5
  let wAng = twoHand ? .56 : .68, headPitch = .04 * breath, stance = 0
  let gunReach = 12.5, gunDrop = 14.5, gunAng = -.58
  let recoil = 0, sink = 0
  if (m === 'swing') {
    const bt = attackBeat(f, a.wind, e.span)
    const tbl = shoot ? valenShot : a.kind === 'spin' ? valenSpin : a.kind === 'overhead' ? valenOverhead : valenCombo
    ;[crouch, lean, handOff, handDrop, wAng, headPitch, stance] = sample(tbl, bt)
    if (shoot) {
      const aim = range(bt, .3, 2.2), kick = range(bt, 2.9, 3.3) * (1 - range(bt, 3.6, 5.2))
      gunReach = mix(12.5, 19.5, aim) - 5.2 * kick
      gunDrop = mix(14.5, 4.2, aim) - 2.6 * kick
      gunAng = mix(-.58, .05, aim) + .26 * kick
    }
  } else if (m === 'step') {
    const fly = range(f, 0, 4) * (1 - range(f, 9, 15))
    const back = (a?.stepDir || -e.d) * e.d < 0
    crouch = 1.2 + 9.5 * fly; lean = back ? -6.5 * fly : 11.5 * fly
    stance = 6 * fly; headPitch = back ? -.12 * fly : .16 * fly
    handOff = back ? 12 : 4; handDrop = 14; wAng = back ? .15 : -.45
  } else if (m === 'hurt' || m === 'kneel' || m === 'dead') {
    const dead = m === 'dead', hurt = m === 'hurt'
    const release = dead ? 1 : 1 - range(f, e.span - (hurt ? 6 : 14), e.span)
    recoil = range(f, 0, 3) * (1 - range(f, 3, 10))
    sink = release * (hurt ? .35 : 1) * range(f, 3, dead ? 22 : 12)
    const slump = dead ? range(f, 18, 44) : 0
    crouch = 1.2 + recoil * 3 + sink * 15 + slump * 13
    lean = 2.0 - recoil * 7.5 + sink * 7.5 + slump * 8
    headPitch = -recoil * .26 + sink * .38 + slump * .42
    handOff = 7.5 - recoil * 5 + slump * 4
    handDrop = 14.5 + sink * 2
    wAng = -.58 + recoil * .45 - slump * .35
    gunReach = 10; gunDrop = 18; gunAng = -1.1
    stance = 2 * sink
  } else if (m === 'change') {
    const hch = range(f, 0, 34), shudder = sin(f * 1.15) * 1.8
    crouch = 1.2 + 10.5 * hch; lean = 2 + 8.5 * hch + shudder
    headPitch = .32 * hch; handOff = 5 + shudder; handDrop = 13; wAng = -.65
    gunReach = 11 - shudder; gunDrop = 4
  }
  const [fOff, fUp] = walkFoot(step, 46)
  const [bOff, bUp] = walkFoot(step + 23, 46)
  const p = {
    crouch, lean, handOff, handDrop, wAng, headPitch, stance,
    gunReach, gunDrop, gunAng,
    frontX: mix(7.8 + stance, fOff + 2.2, speed), frontY: mix(0, fUp, speed),
    backX: mix(-7.8 - stance * .6, bOff - 1.6, speed), backY: mix(0, bUp, speed),
    drift: speed * 14 + abs(lean) * .45
  }
  blendPose(state, p)
  const hipV = 31.5 - p.crouch * .62
  const shV = 53.5 - p.crouch + breath * .5
  p.hipV = hipV; p.shV = shV; p.hip = p.lean * .38; p.shoulder = p.lean; p.neck = p.lean + 1.8
  p.handU = p.shoulder + p.handOff; p.handV = p.shV - p.handDrop
  const tipLen = e.ext ? 46 : 30
  p.tip = {
    x: round(e.x) + e.d * (p.handU + cos(p.wAng) * tipLen),
    y: round(e.y - e.offset) - (p.handV + sin(p.wAng) * tipLen),
    u: cos(p.wAng) * e.d, v: -sin(p.wAng)
  }
  return p
}

// ---------- THE ANTLERED CLERIC ABOMINATION ----------
// [beat, rumpV, chestU, chestV, headU_off, headV_off, clawU, clawV, farU, farV, jawOpen, headPitch]
const clericSweep = [
  [0,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0],
  [1,  48,  4, 96, 18, 17, 30, 62, 24, 54, .28, -.10],
  [2,  46, -2,102, 16, 20, 38, 86, 22, 68, .42, -.16],
  [3,  44, 30, 74, 27, 10, 68, 34, 38, 28, .48,  .18],
  [4,  46, 34, 70, 26,  8, 62, 18, 34, 20, .30,  .22],
  [5,  48, 22, 82, 23, 11, 34, 18, 30, 22, .18,  .08],
  [6,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0]
]
const clericBackhand = [
  [0,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0],
  [1.4,47, 22, 80, 22, 10, 44, 24, 32, 26, .24,  .08],
  [2,  46, 24, 78, 22,  9, 48, 26, 30, 24, .32,  .10],
  [3,  48,  6, 94, 19, 15,  4, 62, 22, 46, .42, -.12],
  [4.2,49, 12, 90, 20, 14, 16, 42, 26, 32, .22,  0],
  [6,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0]
]
const clericSlam = [
  [0,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0],
  [1,  48,  0,104, 16, 22, 26, 84, 24, 74, .38, -.18],
  [2,  52, -6,112, 14, 26, 30,114, 26, 94, .52, -.24],
  [3,  36, 34, 66, 28,  6, 70,  8, 42, 16, .55,  .28],
  [4,  38, 34, 66, 27,  7, 68,  8, 40, 16, .35,  .26],
  [5,  45, 22, 78, 23, 11, 38, 14, 32, 20, .18,  .10],
  [6,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0]
]
const clericLeap = [
  [0,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0],
  [1.2,36,  6, 72, 20,  8, 28, 22, 24, 20, .28,  .12],
  [2.2,54, 22,102, 24, 20, 48, 92, 40, 74, .48, -.14],
  [3,  34, 36, 64, 29,  6, 72,  8, 46, 14, .56,  .28],
  [4.2,38, 32, 68, 26,  8, 62, 10, 40, 16, .32,  .22],
  [6,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0]
]
const clericRampage = [
  [0,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0],
  [1.8,46, -2,100, 16, 18, 36, 82, 22, 62, .42, -.14],
  [3,  44, 30, 74, 27, 10, 66, 30, 38, 26, .48,  .18],
  [3.9,50, -4,108, 15, 24, 28,110, 26, 88, .54, -.22],
  [4.7,35, 36, 64, 29,  5, 72,  8, 44, 14, .58,  .30],
  [5.3,42, 26, 76, 24, 10, 44, 14, 34, 18, .25,  .14],
  [6,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0]
]
const clericTremor = [
  [0,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0],
  [1.2,52,  2,108, 16, 24, 24,102, 28, 98, .44, -.22],
  [2,  54, -4,114, 14, 28, 28,116, 32,108, .56, -.26],
  [3,  32, 30, 62, 26,  4, 64,  6, 54,  8, .60,  .32],
  [4.2,36, 28, 66, 25,  6, 58,  8, 48, 10, .38,  .26],
  [6,  50, 14, 88, 21, 13, 20, 18, 28, 24, .12, 0]
]

function clericPose(e, state, time) {
  const m = e.act || 'idle', f = e.age || 0, a = e.attack
  const speed = state.speed, step = state.travel
  const phase2 = e.phase === 2
  const sway = sin(time * .068), rupture = phase2 ? (m === 'change' ? clamp01((f - 8) / 24) : 1) : 0
  let rumpV = 50, chestU = 14 + sway * 1.5 + rupture * 2.5, chestV = 88 + sway * 2 + rupture * 2.5
  let headOffU = 21 + rupture * 3, headOffV = 13 + rupture * 3.5
  let clawU = 20, clawV = e.broken ? 13 : 18, farU = 28, farV = 24
  let jawOpen = .12 + rupture * .08, headPitch = 0, howl = 0
  if (m === 'swing') {
    const bt = attackBeat(f, a.wind, e.span)
    const tbl = a.kind === 'slam' ? clericSlam
      : a.kind === 'leap' ? clericLeap
      : a.kind === 'backhand' ? clericBackhand
      : a.kind === 'rampage' ? clericRampage
      : a.kind === 'tremor' ? clericTremor : clericSweep
    ;[rumpV, chestU, chestV, headOffU, headOffV, clawU, clawV, farU, farV, jawOpen, headPitch] = sample(tbl, bt)
    if (e.broken) clawV = min(clawV, 78)
  } else if (m === 'change') {
    howl = sin(f * PI / 78)
    chestU = 10 + rupture * 4; chestV = 88 + howl * 20; rumpV = 50 - howl * 4
    headOffU = 18 - howl * 3; headOffV = 15 + howl * 22
    clawU = 26 + howl * 18; clawV = 22 + howl * 72
    farU = 30 + howl * 14; farV = 26 + howl * 64
    jawOpen = .16 + howl * .52; headPitch = -howl * .28
  } else if (m === 'kneel') {
    const rel = 1 - range(f, e.span - 14, e.span), drop = range(f, 0, 12) * rel
    rumpV = mix(50, 28, drop); chestU = mix(14, 24, drop); chestV = mix(88, 52, drop)
    headOffU = 21; headOffV = mix(13, 3, drop)
    clawU = mix(20, 36, drop); clawV = mix(18, 9, drop)
    farU = mix(28, 30, drop); farV = mix(24, 12, drop)
    jawOpen = .22; headPitch = .32 * drop
  } else if (m === 'hurt') {
    const kick = range(f, 0, 4) * (1 - range(f, 4, 15))
    chestU = 14 - kick * 8; chestV = 88 + kick * 5; headPitch = -kick * .2; jawOpen = .32 * kick + .12
  } else if (m === 'dead') {
    // True monumental collapse onto the viaduct stones (no sinking through the floor!)
    const kneelP = range(f, 0, 18), crash = range(f, 16, 46)
    rumpV = mix(50, 22, kneelP) - crash * 8
    chestU = 14 + kneelP * 10 + crash * 14
    chestV = mix(88, 46, kneelP) - crash * 22
    headOffU = 20 + crash * 6; headOffV = mix(13, 2, kneelP) - crash * 8
    clawU = 24 + kneelP * 16 + crash * 14; clawV = mix(18, 8, kneelP) - crash * 2
    farU = 28 + crash * 14; farV = mix(24, 8, kneelP)
    jawOpen = .42 * (1 - crash * .4); headPitch = .32 * kneelP + .38 * crash
  }
  const [fOff, fUp] = walkFoot(step, 58)
  const [bOff, bUp] = walkFoot(step + 29, 58)
  const rumpU = -19 - rupture * 2
  const p = {
    rumpU, rumpV: rumpV + speed * abs(sin(step * PI / 29)) * 3.5,
    chestU, chestV: chestV + speed * abs(sin(step * PI / 29)) * 3.5,
    headOffU, headOffV, clawU, clawV, farU, farV,
    jawOpen, headPitch, howl, rupture,
    frontX: mix(-4 + 9.5, fOff + 5.5, speed), frontY: mix(5, 5 + fUp, speed),
    backX: mix(-4 - 9.5, bOff - 13.5, speed), backY: mix(5, 5 + bUp, speed)
  }
  blendPose(state, p)
  p.headU = p.chestU + p.headOffU; p.headV = p.chestV + p.headOffV
  p.tip = {
    x: round(e.x) + e.d * (p.clawU + 14),
    y: round(e.y - e.offset) - (p.clawV + 4),
    u: e.d * .7, v: .7
  }
  return p
}

// ---------- FATHER VALEN PHASE 2 (WEREWOLF BEAST) ----------
// [beat, rumpV, chestU, chestV, headOffU, headOffV, nearU, nearV, farU, farV, jawOpen, headPitch]
const wolfFlurry = [
  [0,  42, 14, 73, 19, 8, 36, 20, 39, 21, .16, 0],
  [1.6,38,  4, 80, 17,12, 22, 64, 48, 22, .38, -.12],
  [3,  38, 30, 64, 24, 6, 62, 24, 20, 62, .48,  .16],
  [3.8,37, 26, 66, 23, 8, 22, 58, 62, 22, .46,  .10],
  [4.6,36, 32, 62, 25, 6, 64, 20, 26, 50, .52,  .18],
  [5.4,40, 22, 68, 21, 7, 44, 22, 38, 24, .24,  .08],
  [6,  42, 14, 73, 19, 8, 36, 20, 39, 21, .16, 0]
]
const wolfRend = [
  [0,  42, 14, 73, 19, 8, 36, 20, 39, 21, .16, 0],
  [1.5,38,  2, 82, 16,13, 18, 66, 26, 54, .36, -.14],
  [2.1,37, -2, 84, 15,14, 14, 72, 24, 58, .44, -.16],
  [3,  36, 32, 62, 25, 6, 66, 22, 46, 20, .52,  .18],
  [4.2,39, 26, 66, 22, 7, 54, 18, 42, 20, .30,  .12],
  [6,  42, 14, 73, 19, 8, 36, 20, 39, 21, .16, 0]
]
const wolfLeap = [
  [0,  42, 14, 73, 19, 8, 36, 20, 39, 21, .16, 0],
  [1.2,28,  6, 58, 18, 4, 26, 18, 28, 18, .32,  .14],
  [2.2,48, 24, 82, 22,12, 54, 68, 52, 62, .48, -.12],
  [3,  30, 32, 56, 25, 5, 64, 10, 56, 12, .56,  .26],
  [4.3,35, 26, 64, 22, 7, 50, 14, 46, 16, .28,  .14],
  [6,  42, 14, 73, 19, 8, 36, 20, 39, 21, .16, 0]
]

function wolfPose(e, state, time) {
  const m = e.act || 'idle', f = e.age || 0, a = e.attack
  const speed = state.speed, step = state.travel
  const sway = sin(time * .082), leapAir = m === 'swing' && a?.kind === 'leap' && e.offset > 4 ? clamp01(e.offset / 48) : 0
  let rumpV = 42, chestU = 14 + sway * 1.5, chestV = 73 + sin(time * .072) * 2
  let headOffU = 19, headOffV = 8, nearU = 36, nearV = 20, farU = 39, farV = 21
  let jawOpen = .14, headPitch = 0, howl = 0, grow = 1
  if (m === 'swing') {
    const bt = attackBeat(f, a.wind, e.span)
    const tbl = a.kind === 'leap' ? wolfLeap : a.kind === 'flurry' ? wolfFlurry : wolfRend
    ;[rumpV, chestU, chestV, headOffU, headOffV, nearU, nearV, farU, farV, jawOpen, headPitch] = sample(tbl, bt)
  } else if (m === 'change') {
    howl = sin(f * PI / 78)
    grow = .72 + .28 * clamp01((f - 36) / 18)
    chestV = 73 + howl * 18; headOffV = 8 + howl * 19; jawOpen = .16 + howl * .48; headPitch = -howl * .26
    nearU = 30; nearV = 22 + howl * 38; farU = 34; farV = 24 + howl * 32
  } else if (m === 'kneel') {
    const rel = 1 - range(f, e.span - 14, e.span), drop = range(f, 0, 12) * rel
    rumpV = mix(42, 24, drop); chestV = mix(73, 41, drop); headOffV = mix(8, -1, drop)
    nearU = 38; nearV = mix(20, 11, drop); farU = 38; farV = mix(21, 11, drop)
    headPitch = .32 * drop; jawOpen = .22
  } else if (m === 'hurt') {
    const kick = range(f, 0, 4) * (1 - range(f, 4, 15))
    chestU = 14 - kick * 7; chestV = 73 + kick * 4; headPitch = -kick * .2; jawOpen = .3 * kick + .14
  } else if (m === 'dead') {
    const kneelP = range(f, 0, 16), crash = range(f, 14, 42)
    rumpV = mix(42, 18, kneelP) - crash * 6
    chestU = 14 + kneelP * 8 + crash * 12
    chestV = mix(73, 36, kneelP) - crash * 16
    headOffU = 19 + crash * 5; headOffV = mix(8, 0, kneelP) - crash * 6
    nearU = 42 + crash * 12; nearV = 10 - crash * 2
    farU = 46 + crash * 10; farV = 10 - crash * 2
    headPitch = .3 * kneelP + .36 * crash; jawOpen = .35
  }
  const [fOff, fUp] = walkFoot(step, 52)
  const [bOff, bUp] = walkFoot(step + 26, 52)
  const rumpU = -20 - leapAir * 6
  const p = {
    rumpU, rumpV: rumpV + speed * abs(sin(step * PI / 26)) * 3.5 + leapAir * 5,
    chestU: chestU + leapAir * 6, chestV: chestV + speed * abs(sin(step * PI / 26)) * 3.5 + leapAir * 4,
    headOffU, headOffV, nearU, nearV, farU, farV,
    jawOpen, headPitch, howl, grow, leap: leapAir,
    frontX: mix(-10, fOff - 4.5, speed) - leapAir * 10, frontY: mix(4.5, 4.5 + fUp, speed),
    backX: mix(18, bOff + 10.5, speed) - leapAir * 10, backY: mix(4.5, 4.5 + bUp, speed)
  }
  blendPose(state, p)
  p.headU = p.chestU + p.headOffU; p.headV = p.chestV + p.headOffV
  p.tip = {
    x: round(e.x) + e.d * (p.nearU + 12),
    y: round(e.y - e.offset) - (p.nearV + 3),
    u: e.d * .7, v: .7
  }
  return p
}

// ---------- ARCHBISHOP MALAKOR, THE WEEPING SERAPH (BOSS 3) ----------
// [beat, hoverY, lean, flailU, flailV, staffU, staffV, staffAng, headPitch, wingSpread]
const malakorFlail = [
  [0,  16,  2,  16, 46, -12, 48, 1.35,  0,   0],
  [1.3,20, -8, -18, 72, -16, 56, 1.85, -.10, .35],
  [2.0,22,-10, -24, 82, -18, 60, 2.05, -.14, .55],
  [3.0,14, 14,  58, 34,   8, 42, 0.85,  .16, .85],
  [4.0,13, 16,  52, 22,  10, 38, 0.72,  .18, .65],
  [5.2,15,  6,  28, 38,  -6, 46, 1.18,  .06, .2],
  [6,  16,  2,  16, 46, -12, 48, 1.35,  0,   0]
]
const malakorLance = [
  [0,  16,  2,  16, 46, -12, 48, 1.35,  0,   0],
  [1.4,19, -9,  -8, 58, -22, 46, 0.12, -.08, .4],
  [2.1,20,-11, -12, 62, -26, 44, 0.04, -.12, .6],
  [3.0,15, 17,  10, 40,  46, 42,-0.02,  .14, .9],
  [4.1,15, 16,  12, 38,  42, 40,-0.06,  .12, .7],
  [5.2,16,  6,  15, 44,   6, 46, 0.88,  .04, .25],
  [6,  16,  2,  16, 46, -12, 48, 1.35,  0,   0]
]
const malakorCast = [
  [0,  16,  2,  16, 46, -12, 48, 1.35,  0,   0],
  [1.5,28, -4,  22, 82, -20, 80, 1.65, -.22, .85],
  [2.4,34, -2,  26, 90, -24, 88, 1.72, -.28, 1.0],
  [3.2,26,  6,  34, 62,  16, 72, 1.15, -.10, .9],
  [4.6,20,  4,  22, 52,  -4, 56, 1.28,  0,   .45],
  [6,  16,  2,  16, 46, -12, 48, 1.35,  0,   0]
]
const malakorDive = [
  [0,  16,  2,  16, 46, -12, 48, 1.35,  0,   0],
  [1.4,44, -6, -12, 74, -18, 66, 2.25, -.16, 1.0],
  [2.2,48,  8, -16, 78, -20, 72, 2.35,  .12, 1.0],
  [3.0,10, 20,  60, 28,  34, 34, 0.25,  .26, .95],
  [4.2,14, 14,  48, 26,  22, 36, 0.55,  .18, .65],
  [6,  16,  2,  16, 46, -12, 48, 1.35,  0,   0]
]
const malakorSurge = [
  [0,  16,  2,  16, 46, -12, 48, 1.35,  0,   0],
  [1.6,34, -4,  18, 86, -14, 88, 1.62, -.24, .9],
  [2.2,36, -2,  22, 92, -16, 94, 1.58, -.26, 1.0],
  [3.0, 6, 14,  46, 14,  28, 16,-0.75,  .30, .8],
  [4.3, 8, 12,  42, 16,  24, 18,-0.65,  .24, .55],
  [6,  16,  2,  16, 46, -12, 48, 1.35,  0,   0]
]

function malakorPose(e, state, time) {
  const m = e.act || 'idle', f = e.age || 0, a = e.attack
  const phase2 = e.phase === 2
  const floatWave = sin(time * .065) * 3.8 + (phase2 ? 6 : 0)
  const wingBeat = phase2 ? .65 + .35 * sin(time * .11) : 0
  let hover = 16 + floatWave, lean = 2 + state.speed * 5.5
  let flailU = 18, flailV = 46 + floatWave * .5
  let staffU = -12, staffV = 48 + floatWave * .4, staffAng = 1.35
  let headPitch = .03 * sin(time * .05), wingSpread = wingBeat, haloSpin = time * (phase2 ? .06 : .025)
  let ascent = phase2 ? 1 : 0
  if (m === 'swing') {
    const bt = attackBeat(f, a.wind, e.span)
    const tbl = a.kind === 'lance' ? malakorLance
      : a.kind === 'dive' ? malakorDive
      : a.kind === 'surge' ? malakorSurge
      : (a.kind === 'pillars' || a.kind === 'volley') ? malakorCast : malakorFlail
    let ws = 0
    ;[hover, lean, flailU, flailV, staffU, staffV, staffAng, headPitch, ws] = sample(tbl, bt)
    if (phase2) { hover += 5; wingSpread = max(wingBeat, ws) }
  } else if (m === 'step') {
    const fly = range(f, 0, 5) * (1 - range(f, 11, 18))
    hover = 22 + fly * 12; lean = (a?.stepDir || -e.d) * e.d * 14 * fly; wingSpread = phase2 ? 1 : 0
  } else if (m === 'change') {
    const burst = range(f, 14, 42)
    ascent = burst; hover = 16 + 24 * sin(f * PI / 78) + burst * 8
    lean = -4 * sin(f * PI / 78); flailU = 26 * burst + 12; flailV = 66 + 22 * burst
    staffU = -24 * burst - 10; staffV = 66 + 22 * burst; staffAng = 1.55
    headPitch = -.28 * sin(f * PI / 78); wingSpread = burst
  } else if (m === 'kneel') {
    const rel = 1 - range(f, e.span - 14, e.span), drop = range(f, 0, 12) * rel
    hover = mix(16, 1, drop); lean = mix(2, 12, drop); headPitch = .36 * drop
    flailU = 24; flailV = mix(46, 18, drop); staffU = -6; staffV = mix(48, 22, drop); staffAng = .65
    wingSpread = phase2 ? .25 : 0
  } else if (m === 'hurt') {
    const kick = range(f, 0, 4) * (1 - range(f, 4, 15))
    lean = 2 - kick * 9; hover += kick * 3; headPitch = -.24 * kick
  } else if (m === 'dead') {
    const drop = range(f, 0, 22), slump = range(f, 20, 52)
    hover = mix(16, 0, drop) - slump * 4
    lean = 2 + drop * 12 + slump * 10
    headPitch = .32 * drop + .45 * slump
    flailU = 28 + slump * 12; flailV = mix(46, 8, drop)
    staffU = 14 + slump * 8; staffV = mix(48, 6, drop); staffAng = -.18
    wingSpread = phase2 ? max(0, .8 - slump * .7) : 0
  }
  const p = {
    hover, lean, flailU, flailV, staffU, staffV, staffAng,
    headPitch, wingSpread, haloSpin, ascent
  }
  blendPose(state, p)
  const useStaff = m === 'swing' && a?.kind === 'lance'
  p.tip = useStaff
    ? { x: round(e.x) + e.d * (p.staffU + cos(p.staffAng) * 44), y: round(e.y - e.offset) - (p.staffV + sin(p.staffAng) * 44), u: cos(p.staffAng) * e.d, v: -sin(p.staffAng) }
    : { x: round(e.x) + e.d * (p.flailU + 16), y: round(e.y - e.offset) - (p.flailV - 6), u: e.d * .7, v: .7 }
  return p
}

const clamp01 = v => min(1, max(0, v))

export class BossMotion {
  constructor() { this.cast = new WeakMap() }
  update(e, time, reduced = false) {
    let s = this.cast.get(e)
    const isWolf = e.type === 'valen' && e.phase === 2 && (e.act !== 'change' || e.age > 38)
    const form = e.type === 'malakor' ? 'malakor' : e.type === 'cleric' ? 'cleric' : isWolf ? 'wolf' : 'valen'
    if (s?.time === time && s.form === form) {
      if (reduced) s.path.length = 0
      return s
    }
    if (!s || time - s.time > 2 || s.form !== form) {
      s = { time, form, x: e.x, travel: 0, speed: 0, path: [], elapsed: 0, blend: 5 }
      this.cast.set(e, s)
    }
    if (s.action !== e.act || s.attack !== e.attack) {
      s.action = e.act; s.attack = e.attack; s.elapsed = 0; s.from = s.pose
      s.blend = e.act === 'idle' ? 7 : e.act === 'swing' ? 5 : e.act === 'dead' ? 6 : 4
      s.path.length = 0
    }
    const dist = e.act === 'idle' ? min(4, abs(e.x - s.x)) : 0
    s.travel += dist
    const pace = unit(dist / .45)
    s.speed += min(.22, max(-.22, pace - s.speed))
    const p = form === 'malakor' ? malakorPose(e, s, time)
      : form === 'cleric' ? clericPose(e, s, time)
      : form === 'wolf' ? wolfPose(e, s, time)
      : valenP1Pose(e, s, time)
    p.time = time
    s.time = time; s.x = e.x; s.elapsed++; s.pose = p
    const a = e.attack
    const activeTrail = e.act === 'swing' && a && a.kind !== 'shot' && a.kind !== 'volley' && a.kind !== 'pillars' && (
      (e.age >= a.wind - 4 && e.age <= a.wind + 6) ||
      ((a.kind === 'combo' || a.kind === 'rampage' || a.kind === 'flurry') && e.age >= a.wind + 5 && e.age <= a.wind + 23)
    )
    if (!reduced && p.tip && activeTrail) {
      s.path.unshift(p.tip)
      if (s.path.length > 6) s.path.pop()
    } else s.path.length = 0
    return s
  }
}
