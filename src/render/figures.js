import {drawStrike} from '../animation/keyframes.js'
// Hybrid SculptGrid + Hand-Crafted Baroque Pixel-Blueprint & Scale2x RotSprite Atelier.
// Articulated body masses, limbs, flowing coats, antlers and manes animate smoothly on PixelCore's
// integer SculptGrid (5-band chiaroscuro + selout), while focal heads, armor cuirasses, skulls,
// skeletal ribcages, and every trick/enemy weapon stamp razor-sharp hand-pixeled blueprints.
import { createTwoBone, solveTwoBone } from '../../engine/anim/ik.js'
import { createFigure } from '../../engine/anim/figure.js'
import { drawDisplayList } from '../../engine/anim/rig.js'
import { makeStyle, liveStyle } from '../../engine/gfx/batch.js'
import { hash2 } from '../../engine/core/rng.js'
import { clamp, R_COAT, R_STEEL, R_LEATHER, R_BRASS, R_WINE, R_BONE, R_HIDE, R_FUR, R_SKIN } from '../world/city.js'
import {
  INK, stamp, stampRot, compileSprite, relic, VOTIVE_BELL,
  SAW_FORMS, SWORD_FORMS, WP_PORTRAIT_CLEAVER, WP_PISTOL, PORTRAIT_PISTOL, WP_BLUNDERBUSS,
  WP_VALEN_AXE_1H, WP_VALEN_AXE_2H, WP_CATHEDRAL_SLAB, WP_TORCH, WP_MOB_CLEAVER, WP_PITCHFORK, WP_MUSKET
} from './pixelart.js'
import {
  splineRibbon, curvedMuscle, limbSegment, furLock, clothDrape,
  paintMask, paintRun, paintCluster, addBounceRim, finishSculpt
} from './sculpt.js'
import {
  buildToneMap,
  MASK_CLERIC_SKULL, MASK_CLERIC_JAW,
  MASK_WOLF_HEAD, MASK_WOLF_JAW,
  MASK_VALEN_HEAD, MASK_SUN_MEDALLION,
  MASK_HUNTER_HEAD, MASK_HUNTER_PORTRAIT_HEAD,
  MASK_TORCH_HEAD, MASK_SAW_HEAD, MASK_FORK_HEAD, MASK_RIFLE_HEAD,
  MASK_HOUND_HEAD, MASK_HOUND_JAW, MASK_TROLL_HEAD
} from './sculpt-masks.js'

const { sin, cos, round, abs, PI, max } = Math

const FLASH_OUT = 0x1a060e
const FLASH_FILL = 0xf6f0de
const GHOST_OUT = 0x16050c
const GHOST_DARK = 0x191a27
const GHOST_MID = 0x370a18
const GHOST_HI = 0x661325

const PU = new Float64Array(32)
const PV = new Float64Array(32)
const PT = new Float64Array(2)
const PT2 = new Float64Array(2)

function poly(fig, part, ...coords) {
  const n = coords.length >> 1
  for (let i = 0; i < n; i++) {
    PU[i] = coords[i * 2]
    PV[i] = coords[i * 2 + 1]
  }
  fig.poly(PU, PV, n, part)
}

function makeAltPalettes(fig) {
  const n = fig.colors.length
  const flash = new Array(n).fill(FLASH_FILL)
  flash[0] = 0; flash[1] = FLASH_OUT
  const ghost = new Array(n).fill(GHOST_DARK)
  ghost[0] = 0; ghost[1] = GHOST_OUT
  for (let i = 2; i < n; i++) {
    const c = fig.colors[i]
    const lum = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11
    ghost[i] = lum > 140 ? GHOST_HI : lum > 70 ? GHOST_MID : GHOST_DARK
  }
  return { flash, ghost }
}

const STY_FIG = liveStyle({ z: 0.35, occ: 0, emis: 0, outline: null, shade: 'flat' })
const STY_CLERIC_CORE = liveStyle({ z: 0.371, occ: 0, emis: 120, outline: null, shade: 'flat' })
const S_EMIS0 = makeStyle({ emis: 0 })

const TMP_SIG = new Int32Array(32)
function sigMatches(sig, len) {
  for (let i = 0; i < len; i++) if (sig[i] !== TMP_SIG[i]) return false
  return true
}
function sigStore(sig, len) {
  for (let i = 0; i < len; i++) sig[i] = TMP_SIG[i]
}
function makeSingletonCache() {
  return { valid: false, sig: new Int32Array(32), a0: 0, a1: 0, a2: 0, a3: 0, a4: 0, a5: 0 }
}
function makeDLCache(cap) {
  return {
    rx: new Int16Array(cap),
    ry: new Int16Array(cap),
    rw: new Int16Array(cap),
    rh: new Int16Array(cap),
    key: new Uint8Array(cap),
    n: 0, nSil: 0, dropped: 0, cap,
    valid: false,
    sig: new Int32Array(28),
    gripX: 0, gripY: 0,
  }
}
function copyListInto(src, dst) {
  const n = src.n
  if (n > dst.cap) {
    let cap = dst.cap || 512
    while (cap < n) cap <<= 1
    dst.rx = new Int16Array(cap)
    dst.ry = new Int16Array(cap)
    dst.rw = new Int16Array(cap)
    dst.rh = new Int16Array(cap)
    dst.key = new Uint8Array(cap)
    dst.cap = cap
  }
  const srx = src.rx, sry = src.ry, srw = src.rw, srh = src.rh, sk = src.key
  const drx = dst.rx, dry = dst.ry, drw = dst.rw, drh = dst.rh, dk = dst.key
  for (let i = 0; i < n; i++) {
    drx[i] = srx[i]; dry[i] = sry[i]; drw[i] = srw[i]; drh[i] = srh[i]; dk[i] = sk[i]
  }
  dst.n = n
  dst.nSil = src.nSil
  dst.dropped = src.dropped
}

function drawList(r, list, colors, alt, rx, ry, z, flash, ghost) {
  const b = r.batch
  STY_FIG.z = z
  b.style(STY_FIG)
  drawDisplayList(b, list, rx, ry, ghost ? alt.ghost : flash ? alt.flash : colors)
}

function drawFig(r, fig, alt, rx, ry, z, flash, ghost) {
  drawList(r, fig.G.list, fig.colors, alt, rx, ry, z, flash, ghost)
}

// Break the silhouette into rising cinders after the body has buckled.
// The display list is regenerated on every draw, including during hitstop.
function drawEnemy(r,e,kit,rx,ry,z){
  const {fig,alt,P}=kit
  if(e.act==='dead' && e.age>24){
    const list=fig.G.list, progress=(e.age-24)/19
    const ember=fig.info.key0[P.fire]
    for(let i=0;i<list.n;i++){
      const seed=hash2(list.rx[i],list.ry[i],71)
      const lift=progress*1.32-seed
      if(lift<=0)continue
      list.ry[i]-=round(140*lift*lift)
      list.rx[i]+=round(9*lift*sin(i))
      if(lift>.22){list.rw[i]=0;continue}
      if(lift>.07){
        list.key[i]=seed>.87?ember:1
        list.rw[i]=list.rh[i]=1
      }
    }
  }
  drawFig(r,fig,alt,rx,ry,z,e.flash>0,false)
}

function applyLight(fig, lightDir) {
  if (lightDir) fig.light(lightDir[0], lightDir[1])
  else fig.light(-0.58, -0.82)
}

function stampMode(flash, ghost) {
  if (ghost) return 2
  if (flash) return 1
  return 0
}

// =================================================================================================
// 1. THE HUNTER — sculpted organically at both 65px gameplay and 150px title portrait resolutions.
function buildHunterFig(size, root, march, maxRects, k) {
  const fig = createFigure({
    size, root, march, maxRects, outline: INK, selout: true, light: [-0.58, -0.82],
    parts: {
      lining: {ramp:R_WINE, base:2, seam:false},
      back: {ramp:R_COAT, dim:1, seam:false},
      far: {ramp:R_LEATHER, seam:false},
      breeches: {ramp:R_COAT, base:2, seam:false},
      boot: {ramp:[0x090910,0x17131c,0x33232a,0x583b36,0x93634a],base:2,seam:false},
      bootShade: {ramp:R_COAT,base:1,seam:false},
      oxblood: {ramp:R_WINE,base:1,seam:false},
      claret: {ramp:R_WINE,base:2,seam:false},
      crimson: {ramp:R_WINE,base:4,seam:false},
      leather: {ramp:R_LEATHER, base:3, finish:'gloss', seam:false},
      iron: {ramp:R_STEEL, base:3, finish:'metal', seam:false},
      velvet: {ramp:R_COAT, base:2, seam:false},
      silk: {ramp:R_COAT, base:3, seam:false},
      sash: {ramp:R_WINE, base:3, seam:false},
      sleeve: {ramp:R_COAT, base:3, seam:false},
      plate: {ramp:R_STEEL, base:4, finish:'metal', seam:false},
      brass: {ramp:R_BRASS, base:3, finish:'gloss', seam:false},
      bone: {ramp:R_BONE, base:4, seam:false},
      ink: {ramp:[INK], flat:true},
      gold: {ramp:[R_BRASS[4]], flat:true},
      glint: {ramp:[R_STEEL[6]], flat:true},
      edge: {ramp:[R_STEEL[3]], flat:true},
      eye: {ramp:[0xffda85], flat:true},
      skin: {ramp:R_SKIN,base:3,seam:false}
    }
  })
  const P = fig.part
  const tmap = buildToneMap(fig, {
    coat: P.velvet, wine: P.lining, leather: P.leather,
    steel: P.iron, brass: P.brass, bone: P.bone, eye: P.eye, skin:P.skin
  })
  const shape = poly.bind(null, fig)
  const line = (part, ax, ay, bx, by, width = .52, end = width) =>
    fig.capsule(ax, ay, bx, by, width * k, end * k, part)
  const stud = (part, x, y, w, h = w) => fig.ellipse(x, y, w, h, part)
  return { fig, alt: makeAltPalettes(fig), tmap, shape, line, stud, cache: makeSingletonCache() }
}
const HUNTER_PLAY = buildHunterFig([164, 120], [82, 104], 18, 3600, 1.0)
const HUNTER_PORT = buildHunterFig([316, 212], [158, 194], 34, 8800, 2.29)

// Pre-allocated 10-slot ring pool for Hunter dash/plunge afterimages (zero re-sculpting!).
const GHOST_POOL_SIZE = 10
const GHOST_MAX_STAMPS = 6
function makeStampRec() {
  return { sp: null, dx: 0, dy: 0, angle: 0, rot: false, dz: 0 }
}
const LAST_HUNTER_STAMPS = Array.from({ length: GHOST_MAX_STAMPS }, makeStampRec)
let lastHunterStampCount = 0
function recordHunterStamp(sp, dx, dy, angle, rot, dz) {
  if (lastHunterStampCount >= GHOST_MAX_STAMPS) return
  const rec = LAST_HUNTER_STAMPS[lastHunterStampCount++]
  rec.sp = sp; rec.dx = dx; rec.dy = dy; rec.angle = angle; rec.rot = rot; rec.dz = dz
}
const GHOST_POOL = Array.from({ length: GHOST_POOL_SIZE }, () => {
  const cap = HUNTER_PLAY.fig.G.list.rx.length
  return {
    rx: new Int16Array(cap), ry: new Int16Array(cap),
    rw: new Int16Array(cap), rh: new Int16Array(cap),
    key: new Uint8Array(cap),
    n: 0, nSil: 0, dropped: 0, cap,
    x: 0, y: 0, d: 1,
    stamps: Array.from({ length: GHOST_MAX_STAMPS }, makeStampRec),
    nStamps: 0,
  }
})
let ghostRingNext = 0

export function resetHunterGhosts() {
  ghostRingNext = 0
  for (let i = 0; i < GHOST_POOL_SIZE; i++) {
    GHOST_POOL[i].n = 0
    GHOST_POOL[i].nStamps = 0
  }
}

export function captureHunterGhost(rx, ry, d) {
  const id = ghostRingNext
  ghostRingNext = (ghostRingNext + 1) % GHOST_POOL_SIZE
  const slot = GHOST_POOL[id]
  copyListInto(HUNTER_PLAY.fig.G.list, slot)
  slot.x = rx; slot.y = ry; slot.d = d
  slot.nStamps = lastHunterStampCount
  for (let i = 0; i < lastHunterStampCount; i++) {
    const s = LAST_HUNTER_STAMPS[i], dst = slot.stamps[i]
    dst.sp = s.sp; dst.dx = s.dx; dst.dy = s.dy; dst.angle = s.angle; dst.rot = s.rot; dst.dz = s.dz
  }
  return id
}

export function drawHunterGhost(r, slotId) {
  if (slotId < 0 || slotId >= GHOST_POOL_SIZE) return
  const slot = GHOST_POOL[slotId]
  if (slot.n === 0) return
  const z = 0.405
  drawList(r, slot, HUNTER_PLAY.fig.colors, HUNTER_PLAY.alt, slot.x, slot.y, z, false, true)
  const b = r.batch, x = slot.x, y = slot.y, d = slot.d
  for (let i = 0, n = slot.nStamps; i < n; i++) {
    const st = slot.stamps[i]
    if (st.rot) stampRot(b, st.sp, x + st.dx, y + st.dy, st.angle, d, z + st.dz, 2)
    else stamp(b, st.sp, x + st.dx, y + st.dy, d, z + st.dz, 2)
  }
}

// Shaped articulated gauntleted hands wrapping cleanly over hilts (curved knuckles & thumb!).
const GRIP = compileSprite([
  '.kMWak',
  'kSUuUk',
  'ksULlk',
  '.klLk.',
], 2, 2)
const GRIP_LARGE = compileSprite([
  '..ksmMWWa..',
  '.ksMMmSSmk.',
  'kasSuUuULsk',
  'kaslULULulk',
  'kaslULululk',
  '.kallLLllk.',
  '..kkuUULk..',
  '...kkkkk...',
], 5, 4)

// Fingers on the near side of the hilt. Paired highlights pick out the
// knuckles, with the thumb crossing the index finger on the upper edge.
const hunterFist=compileSprite([
  '..kkkkkk..',
  '.kSmMWMsk.',
  'ksSmmmsLUk',
  'kaSsasuUuk',
  'kssMSmmULk',
  '.kUakSkslk',
  '.kLukLkLkk',
  '..kkkkk...'
],5,4,true)
const portraitFist=compileSprite([
  '......kkkkkkkkk....',
  '....kkssSmMMmmSkk..',
  '...ksSmmMWWMmmSSak.',
  '..ksSmmmMmmSsSSaUk.',
  '.kaSmmmSssaaakgGUuk',
  '.kaSmSsaasSmmmSkUuk',
  'kasSssasmMWMmmmSkLk',
  'kassaaSSssssaassklk',
  'kaaSsmMMsSMSsSMmklk',
  'kassSMmSksmskamSkk.',
  '.kaasULklUSklluLk..',
  '.kasULkkULLkLullk..',
  '..klLlkLulkLLllk...',
  '...kkllllklllkk....',
  '.....kkkkkkkk......'
],9,7,true)
const pistolHand=compileSprite([
  '.kkkkkk..',
  'kSmmsUUk.',
  'kssSuLkUk',
  'kaLUUUkk.',
  'kLulLLk..',
  '.kLuUlk..',
  '..kkkk...'
],3,3)
const portraitPistolHand=compileSprite([
  '....kkkkkkkk.....',
  '..kkssSSmMMkk....',
  '.ksSmmMSsuUUUkk..',
  'ksSMMSsaluUuUuUk.',
  'kssSsaaluULkkLUk.',
  'kaaaasSsmMMkkklk.',
  'kasSuUUuUULk..k..',
  'ksSLulLLLLlk.....',
  'kaLuUUuUULk......',
  'kaluLLLLllk......',
  '.kluUUuuLk.......',
  '..klllllk........',
  '...kkkkk.........'
],6,6)

// The local fabric chart runs from the clasp towards the free edge (u)
// and down the back (v). All folds, tears and stitches deform with it.
// The higher top edge catches the gust first. The velvet hem lags behind.
function hunterCape(fig, x, y, clock, gust, lift, lag, portrait) {
  const P=fig.part
  const length=portrait?1.08:0.85+lift*.018
  const flow=portrait ? .12 : clamp(lift/19,0,1)
  const turn=sin(clock*.046)
  const high=clock*.083
  const deflect=clamp(gust*.13,-2,2)
  function cloth(part,...path) {
    for(let i=0;i<path.length;i+=2) {
      const u=path[i],v=path[i+1],q=clamp((u-3)/43), depth=clamp(v/36)
      const wave=high-u*.153-v*.066
      const swell=sin(PI*q)
      const sail=q*((4.7+depth)*sin(wave)+2.6*sin(wave*.48+turn)+deflect+lag*(1-depth*.62))
      const sag=(3.45+depth)*swell*(1-.7*flow)+q*(2.2+depth)
      // Fold the lower weight back under the mantle before it can drag
      // across the rear boot. Keep the free edge flying during a lunge.
      const tuck=max(0,v-17)*.28
      const fall=(v-tuck)*(1-flow*.30)+sag-sail-q*flow*6
      PU[i>>1]=x-u*length+q*(sin(wave+.6)*1.9-depth*lift*.23)
      PV[i>>1]=y-fall*Math.min(1,(y-9)/33)
    }
    fig.poly(PU,PV,path.length>>1,part)
  }
  // Farthest split of the mantle, showing its almost black satin underside.
  cloth(P.ink, 1,1, 15,2, 32,11, 46,18, 39,18, 43,22, 36,21,
    32,25, 37,29, 31,28, 26,31, 33,32, 23,33, 19,35, 14,36, 16,32, 8,33, 5,26, 0,19)
  cloth(P.oxblood, 7,9, 29,14, 39,21, 33,20, 36,23, 31,23, 29,25, 33,28,
    26,27, 21,31, 16,33, 19,29, 10,31, 7,26)
  cloth(P.lining, 12,18, 20,23, 33,27, 24,26, 17,24, 11,21)
  cloth(P.sash, 14,26, 23,27, 20,29, 15,30, 18,28)
  cloth(P.lining,20,31,28,30,34,31,29,32,24,31.5,17,35)
  cloth(P.oxblood,19,33,39,32,33,33,28,33,21,35,15,36)
  // Long, wind-torn point, then the main weight of the silk. Leave cuts
  // between the two trailing sections so the skyline shows through.
  cloth(P.ink, -2,0, 6,-3, 14,-3, 22,-.5, 29,3, 36,4, 44,3, 49,1,
    45,6, 42,8, 48,8, 45,11, 36,13, 46,17, 38,17, 34,16,
    39,21, 31,19, 24,18, 16,16, 10,12, 5,12)
  cloth(P.claret, 0,1, 7,-2, 14,-2, 22,1, 29,4, 36,5, 43,4, 47,2,
    41,8, 37,9, 46,9, 39,11, 33,12, 43,16, 36,15, 29,13, 19,13,
    12,10, 6,11)
  cloth(P.sash, 0,1, 9,-2.6, 15,-2, 24,1, 32,5, 43,4, 38,7, 32,8,
    24,6, 14,2, 8,2)
  cloth(P.crimson, 6,-1.3, 10,-2.5, 15,-1.9, 22,.4, 29,4.6, 20,1.6, 12,-.4)
  cloth(P.oxblood, 5,3, 14,2, 23,6, 30,9, 40,10, 32,11, 25,9, 17,6, 10,6)
  cloth(P.lining, 6,1, 13,1, 17,2.7, 23,6, 15,4)
  // A torn fly behind the selvedge bends on its own bias.
  cloth(P.oxblood, 11,3, 19,4, 27,7, 34,8, 40,6, 46,2, 51,2, 46,4, 44,7,
    40,9, 31,11, 26,9)
  cloth(P.sash, 17,4, 27,7, 35,8, 40,6, 35,9, 30,9)
  // A heavy catenary fold sweeps out from the shoulder blade and rolls over
  // to show a red lining beneath the blue-black outer wool.
  cloth(P.ink, 1,0, 9,3, 15,7, 24,12, 32,14, 39,14, 46,12,
    43,16, 38,19, 33,20, 36,24, 31,23, 26,24, 19,27, 13,31, 8,32, 3,25)
  cloth(P.velvet, 2,1, 10,5, 15,8, 23,12, 32,15, 39,15, 44,13.5,
    40,17, 32,20, 25,20, 18,22, 10,28, 4,24)
  cloth(P.back, 2,7, 12,9, 17,13, 23,16, 34,18, 22,19, 14,17, 6,12)
  cloth(P.silk, 6,2.8, 12,6.3, 20,10.5, 26,13.1, 34,15, 40,15,
    35,16.3, 27,15.7, 20,13, 13,8, 7,6)
  cloth(P.edge, 10,5.5, 15,8, 23,12, 17,10.1)
  cloth(P.ink, 6,10, 12,14, 17,19, 24,21, 31,20, 33,22, 26,23, 16,25, 9,29)
  cloth(P.lining, 8,14, 15,19, 23,22, 32,21, 26,23, 20,23.5, 12,26)
  cloth(P.sash, 12,18, 19,22, 25,23, 19,23.4, 13,21)
  cloth(P.brass, 9,5, 16,9, 24,13, 32,15.3, 40,15, 35,16.2, 30,16,
    23,14.2, 16,10.2)
  cloth(P.gold, 27,14, 33,15.4, 32,16, 28,15.5)
  // The fitting on the trailing edge repeats the enamel tear on the armour.
  cloth(P.ink, 25,10, 28,10.7, 30,8.5, 31,12.5, 35,14, 31,15.7,
    31,19.5, 28,16.8, 24,17.2, 26,14.1)
  cloth(P.brass, 25,11, 28.7,12, 30,9.1, 30.7,13, 34,14.3, 30.5,15.3, 31,18.3,
    28.3,15.8, 25,16.5, 27.6,14)
  cloth(P.gold,27.4,13.4,30,10,29.2,13.1,33.8,14.3,29.3,14.4,29.7,16.5)
  cloth(P.lining,28,13.8,29.5,12.1,30.3,14.5,29,15.5)
  cloth(P.crimson, 28,13.8,29.4,12.3,29.3,14.4)
  if(portrait) {
    // Fine couched stitch on the silk. Short lengths suggest worn piping.
    cloth(P.brass, 8,-1.5, 14,-1.2, 18,.2, 14,-.51, 10,-.76)
    cloth(P.brass, 19,.8, 25,3.28, 30,5.35, 24,3.6)
    cloth(P.brass, 33,5.9, 39,5, 43,3.95, 41,5.2, 36,6.12)
    cloth(P.gold, 28,12.8, 29,13, 29.2,13.6, 28.5,13.33)
    cloth(P.brass, 12,6, 18,9.6, 24,12.1, 31,14.6, 24,12.8, 19,10.8)
    cloth(P.crimson, 30,5.1, 37,4.7, 43,4, 39,5.4, 34,5.9)
    cloth(P.oxblood, 20,2, 28,5, 34,7.1, 28,6.6)
  }
}

const legJoint=createTwoBone()
const PROF_H_THIGH = [[0,4.4,4.1,0],[.32,4.6,4.25,.5],[.67,3.7,3.3,.35],[.87,3.3,3.4,0],[1,2.85,2.6,0]]
const PROF_H_SHIN = [[0,2.85,3,0],[.3,3.43,3.76,-.19],[.6,2.96,3.1,-.25],[.84,2.35,2.55,-.28],[1,2,2.3,0]]
const PROF_H_UARM  = [[0, 3.0, 2.7, 0], [0.45, 2.7, 2.4, 0.25], [1, 2.1, 1.9, 0]]
const PROF_H_FARM  = [[0, 2.3, 2.1, 0], [0.32, 2.4, 2.1, 0.25], [0.82, 1.8, 1.6, 0], [1, 1.6, 1.5, 0]]

function drawHunter(r, e, t, portrait, ghost, lightDir) {
  const kit = portrait ? HUNTER_PORT : HUNTER_PLAY
  const { fig, alt, tmap, shape, line, stud, cache } = kit
  const P = fig.part
  const k = portrait ? 2.29 : 1.0
  const m=e.act, f=e.age, shoot=m==='gun', climb=m==='climb'
  const pose=e.pose
  const clock=portrait?(t&~1):pose.time
  const pistolOut = portrait || (shoot && (!pose.ext || f<20)) || (m==='idle' && !pose.brace)
  const isBlade = !portrait && pose.blade
  const wAng = portrait ? -0.56 : pose.angle
  const qlx = lightDir ? round(lightDir[0] * 20) : -12
  const qly = lightDir ? round(lightDir[1] * 20) : -16
  const qgust = round(clamp((e.gust || 0) * 0.13, -2.4, 2.4) * 10)
  let sigLen = 0
  if (portrait) {
    TMP_SIG[0] = qlx; TMP_SIG[1] = qly; TMP_SIG[2] = e.d; TMP_SIG[3] = clock; TMP_SIG[4] = qgust
    sigLen = 5
  } else if (pose) {
    const vialOut = ((m === 'heal' && f > 6 && f < 32) || (m === 'bomb' && f < 10)) ? 1 : 0
    const attireCode = !e.attire || e.attire === 'hunter' ? 0 : e.attire === 'inquisitor' ? 1 : e.attire === 'charnel' ? 2 : e.attire === 'choir' ? 3 : 4
    TMP_SIG[0] = qlx; TMP_SIG[1] = qly; TMP_SIG[2] = e.d; TMP_SIG[3] = clock; TMP_SIG[4] = qgust
    TMP_SIG[5] = (pistolOut ? 1 : 0) | (climb ? 2 : 0) | (vialOut ? 4 : 0) | (attireCode << 3)
    TMP_SIG[6] = round(pose.lean * 4); TMP_SIG[7] = round(pose.hipV * 4); TMP_SIG[8] = round(pose.shV * 4)
    TMP_SIG[9] = round(pose.hip * 4); TMP_SIG[10] = round(pose.front * 4); TMP_SIG[11] = round(pose.back * 4)
    TMP_SIG[12] = round(pose.heel * 4); TMP_SIG[13] = round(pose.rear * 4)
    TMP_SIG[14] = round(pose.toe * 16); TMP_SIG[15] = round(pose.spur * 16)
    TMP_SIG[16] = round(pose.support * 4); TMP_SIG[17] = round(pose.lower * 4)
    TMP_SIG[18] = round(pose.pitch * 32); TMP_SIG[19] = round(pose.arm * 4)
    TMP_SIG[20] = round(pose.grip * 4); TMP_SIG[21] = round(pose.gripV * 4)
    TMP_SIG[22] = round(pose.drift * 4); TMP_SIG[23] = round(pose.flutter * 4)
    sigLen = 24
  }

  let offX, offY, gripX, gripY, pxX, pxY
  if (sigLen > 0 && cache.valid && sigMatches(cache.sig, sigLen)) {
    offX = cache.a0; offY = cache.a1
    gripX = cache.a2; gripY = cache.a3
    pxX = cache.a4; pxY = cache.a5
  } else {
  const wind=sin(clock*.088)*1.2+clamp((e.gust||0)*.13,-2.4,2.4)
  const wind2=cos(clock*.125)
  const lean=portrait?3.8:pose.lean
  const hipV=portrait?29:pose.hipV
  const shV=portrait?round((47+sin(clock*.056)*.59)*k)/k:pose.shV
  const hip=portrait?lean*.36:pose.hip, shoulder=lean, neck=lean+1.5
  const lag=portrait?0:pose.flutter
  applyLight(fig, lightDir)
  fig.begin({turn:e.d,sx:k,sy:k})

  const drift=portrait?5:pose.drift
  hunterCape(fig,shoulder,shV,clock,e.gust||0,drift,lag,portrait)
  // Narrow end of the neck wrap. It is lighter than the lined mantle,
  // so its corkscrew wave travels ahead of the main folds.
  const end=shoulder-(portrait?49:38+drift*.8)
  const curl=shV+3.7+sin(clock*.091-3.3)*3.5+lag*.58
  const bend=shV+2.4+sin(clock*.091-1)*2.5
  splineRibbon(fig,[[shoulder-4,shV+3,2.6],[shoulder-12,shV+3.6+wind,2],
    [shoulder-23,bend,1.9],[end+8,curl,1.4],[end+2,curl-2,.74],[end-3,curl-1,.12]],P.lining,4)
  splineRibbon(fig,[[shoulder-6,shV+3.7,1.45],[shoulder-12,shV+4.8+wind,1.06],
    [shoulder-23,bend+.5,.96],[end+9,curl+.66,.9],[end+3,curl-1,.14]],P.sash,3)
  shape(P.sash,end+10,curl,end+5,curl+1,end-1,curl+3,end+3,curl,end+8,curl-1)
  // Waist and seat connect the moving thighs behind the short coat.
  stud(P.back,hip,hipV-.8,6.7,4.7)
  // High fitted breeches over a planted rear leg and a flexed lead knee.
  // Every cuff is drawn across the shin axis, including mid-stride.
  function leg(far) {
    const side=far?-1:1
    const foot=portrait?(far?-12:10):(far?pose.back:pose.front)
    const up=portrait?0:far?pose.rear:pose.heel
    const toe=portrait?0:far?pose.spur:pose.toe
    const seat=hip+side*2.8
    const weight=far?P.velvet:P.breeches
    const boot=far?P.bootShade:P.boot
    const ankle=up+3.4
    solveTwoBone(legJoint,seat,-hipV,foot,-ankle,14.65,14.25,1)
    const knee=legJoint.jx, y=-legJoint.jy
    const u=foot, v=ankle
    // Keep the rear thigh under the pelvis, with a small bend at rest.
    const x=knee-(far?clamp((seat-foot)*.49,0,4.7)*clamp(1-up/9):0)
    const thighX=x-seat,thighY=y-hipV
    const tl=Math.hypot(thighX,thighY)||1, nx=-thighY/tl,ny=thighX/tl
    const band=(part,q,width,r)=>{
      const a=seat+thighX*q,b=hipV+thighY*q
      line(part,a-nx*width,b-ny*width,a+nx*width,b+ny*width,r)
    }
    limbSegment(fig,seat,hipV,x,y,PROF_H_THIGH,weight)
    // Shallow fabric tension lines turn with the thigh, from the hip dart
    // to the two bands around the trouser leg.
    const foldX=seat+thighX*.28,foldY=hipV+thighY*.28
    line(far?P.back:P.ink,foldX-2.7*nx,foldY-2.7*ny,foldX+nx,foldY+ny+.85,.74,.19)
    line(far?P.silk:P.edge,foldX-2*nx,foldY-2*ny-.9,foldX+.5,foldY+.09,.52,.16)
    line(P.ink,seat+thighX*.84-2,hipV+thighY*.84+1,x+.7,y+1,.94,.32)
    if(!far){
      // A lit ridge running over the quadriceps, with the lining at the seam.
      splineRibbon(fig,[[seat+1,hipV-.2,1.4],[seat+thighX*.42+nx*1.65,hipV+thighY*.42+ny*1.65,1.6],[x+nx*2,y+ny*2,.4]],P.silk)
      band(P.ink,.49,3.65,1.3)
      band(P.leather,.47,3.55,.75)
      band(P.ink,.68,3.12,.53)
      stud(P.brass,seat+thighX*.5-.4,hipV+thighY*.5,1.42,1.27)
      stud(P.ink,seat+thighX*.5-.3,hipV+thighY*.5,.66,.54)
    }else{
      line(P.velvet,seat-1,hipV-1,x-2.5,y,.97,.51)
      band(P.far,.64,2.95,1)
    }
    limbSegment(fig,x,y,u,v,PROF_H_SHIN,boot)
    const sl=Math.hypot(u-x,v-y)||1, sx=(y-v)/sl,sy=(u-x)/sl
    const rim=(part,q,w,r)=>{
      const a=x+(u-x)*q,b=y+(v-y)*q
      line(part,a-w*sx,b-w*sy,a+w*sx,b+w*sy,r)
    }
    // Iron-edged folded boot cuff with a separate strap beneath it.
    rim(P.ink,.2,3.55,1.56)
    rim(far?P.velvet:P.leather,.19,3.27,1)
    rim(far?P.iron:P.brass,.13,3.35,.56)
    rim(P.ink,.38,2.9,.83)
    const calf=x+(u-x)*.44,mid=y+(v-y)*.44
    line(P.silk,calf-2.6*sx,mid-2.6*sy,u-1.5,v+1,.87,.32)
    if(far) {
      line(P.iron,calf-1.8,mid,u-1.5,v+1.4,1.46,.69)
      line(P.edge,calf-2.4,mid-.5,u-2,v+2,.56,.22)
      line(P.leather,calf-2.4,mid-1,calf+2.3,mid,.84)
      stud(P.brass,calf-1.2,mid-.6,.83)
    }
    line(far?P.velvet:P.iron,calf+sx*1.8,mid+sy*1.8,u+1,v+1.1,.94,.35)
    if(!far) {
      // A fluted half-greave stopping above the ankle joint.
      splineRibbon(fig,[[x+sx*1.4,y+sy*1.4,1.75],
        [calf+sx*.75,mid+sy*.75,1.7],[u+.7,v+1.9,.43]],P.iron)
      line(P.edge,calf+.7,mid+1,u+1.25,v+2,.72,.23)
      line(P.ink,calf-.5,mid+.47,u+.35,v+2,.46,.24)
      line(P.plate,calf+.9,mid+.5,u+2.1,v+3,.64,.24)
      line(P.leather,u-2.4,v+3.9,u+1.6,v+3,.8)
      shape(P.ink,x-3.6,y+1.4,x+.2,y+4,x+4.1,y+2,x+4,y-1,x+.5,y-3.8,x-2.5,y-2)
      shape(P.plate,x-3,y+1.1,x,y+3.3,x+3.4,y+1.7,x+3,y-1,x+.6,y-3,x-2.1,y-1.6)
      shape(P.iron,x-2.8,y+1,x+.4,y+1.5,x+.5,y-2.2,x-2.5,y-1)
      line(P.glint,x-.5,y+2.75,x+2.7,y+1.8,.58,.35)
      stud(P.gold,x-1.8,y+.1,.78)
      if(portrait) {
        line(P.ink,x-.1,y+1.8,x+1,y-1.45,.3)
        line(P.brass,calf-2.7,mid+.45,calf+1,mid-.2,.38)
      }
    } else {
      stud(P.boot,x+.35,y+1,3.2,2.5)
      line(P.silk,x-2.8,y+1,x+1.6,y+2.75,.93,.41)
      line(P.iron,x+1.6,y+2.75,x+3,y+.6,.87)
      stud(P.brass,x+.65,y+1.2,.75)
    }
    // Draw sole, cap and spur in the rotating frame of the foot.
    const ct=cos(toe),st=sin(toe)
    function shoe(part,...points) {
      for(let i=0;i<points.length;i+=2) {
        const a=points[i],b=points[i+1]
        PU[i>>1]=u+a*ct-b*st
        PV[i>>1]=v+a*st+b*ct
      }
      fig.poly(PU,PV,points.length>>1,part)
    }
    shoe(P.ink,-3,3,2,3,3.6,.2,7,-1,7.6,-3.25,2,-3.25,.5,-2.45,.5,-3.3,-3.2,-3.3)
    shoe(boot,-2.6,3,1.8,3,3.1,.2,6.4,-1.1,6.8,-2.4,2,-2.45,-.2,-1.6,-3,-2)
    shoe(P.iron,2,.35,5.5,-.4,7,-2,3.4,-1.5)
    shoe(P.silk,-2,1,-.4,0,2.93,-1.5,-.8,-.92,-2.5,-.4)
    shoe(P.leather,-3,2.5,2.1,1.8,2.4,.3,-2.9,.96)
    shoe(P.gold,-1.2,2.3,.4,2.25,.6,.41,-1,.68)
    shoe(P.iron,-1,1,-5.4,.2,-4,1.8,-1,2)
    shoe(P.brass,-6,.8,-4.3,2,-4.4,.1)
    if(portrait){
      shoe(P.ink,3,-.5,4,-.25,4.3,-1.8)
      shoe(P.glint,4.3,-.31,6,-.72,6.6,-1.35)
    }
    if(far)shoe(P.edge,-2,3.5,-1.3,4,-1.9,1.3)
    if(portrait)shoe(P.edge,2.5,.45,5.3,-.35,6.25,-1.1,4,-.35)
  }
  leg(true)
  leg(false)

  // Far arm (pistol / support grip / vial).
  const shFarU = shoulder + 3.2, shFarV = shV - 1.5
  const gunU = shoulder + (portrait ? 18.4 : pose.support), gunV = shV - (portrait ? 3.55 : pose.lower)
  fig.limb(shFarU, shFarV, gunU, gunV, 10, 9.4, -1, 2.1*k, 1.7*k, 1.4*k, P.back)
  const offU=fig.joint.eu, offV=fig.joint.ev
  limbSegment(fig, fig.joint.ju, fig.joint.jv, offU, offV, PROF_H_FARM, P.far)
  const joint=fig.joint
  const su=offU-joint.ju,sv=offV-joint.jv
  line(P.iron,joint.ju+.4,joint.jv+.55,offU,offV,2.48,1.96)
  line(P.edge,joint.ju+.8,joint.jv+1.7,offU,offV+1.15,.82,.49)
  for(const q of [.17,.69]){
    const cx=joint.ju+q*su,cy=joint.jv+q*sv
    line(P.brass,cx-.24*sv,cy+.24*su,cx+.24*sv,cy-.24*su,.66)
  }
  stud(P.leather,offU,offV,2.4,2.26)
  if (climb) stud(P.iron, offU, offV, 2.0, 1.6)
  if ((m==='heal'&&f>6&&f<32) || (m==='bomb'&&f<10)) {
    stud(P.sash, offU+1, offV+2, 2.2, 2.9)
    line(P.gold, offU, offV+4, offU+2, offV+4, .65)
    line(P.bone, offU+.2, offV+1, offU+.2, offV+2.6, .48)
  }

  // A short riding coat clears the leading leg. Its split opens as
  // the Hunter travels, independently of the cloak at his shoulders.
  const split=hip-14-drift*.42
  const hem=hipV-11+.32*drift+wind2*.97
  shape(P.ink,hip-7,hipV+3,hip+4,hipV,hip-2,hipV-7,split-3,hem-2,split+1,hem+4)
  shape(P.velvet,hip-7,hipV+2,hip+2,hipV,hip-3,hipV-6,split-2,hem-1,split+2,hem+5)
  shape(P.silk,hip-6,hipV,hip-3,hipV-.8,split,hem+1)
  line(P.brass,split-1,hem-.7,hip-2,hipV-6,.52)
  line(P.brass,hip-2,hipV-6,hip+2,hipV,.52)
  line(P.iron,split+2,hem+1,hip-8,hipV-3,.59,.2)
  for(let i=0;i<=9;i++){
    const q=i/9
    stud(i%2?P.iron:P.gold,hip-8+11*q,hipV+.4-4.7*sin(q*PI),.63)
  }

  // Brocade waistcoat, diagonal baldric, double belt, holstered pistol & red glass blood ampoule.
  splineRibbon(fig, [
    [shoulder + 1.2, shV + 0.5, 5.2, 5.0],
    [(shoulder + hip) * 0.5 + 1.2, (shV + hipV) * 0.5, 5.6, 5.2],
    [hip + 0.8, hipV, 5.2, 4.8]
  ], P.leather, 3)
  splineRibbon(fig, [
    [shoulder + 0.4, shV, 3.4, 3.0],
    [hip - 0.5, hipV + 1.5, 3.2, 2.8]
  ], P.velvet, 3)
  for (let i = 0; i < 3; i++) stud(P.gold, shoulder + 4 - i * .65, shV - 6 - i * 3, .68)
  line(P.ink, shoulder + 5, shV - 2, hip - 5, hipV + 3, 1.85)
  line(P.leather, shoulder + 5, shV - 2, hip - 5, hipV + 3, 1.22)
  line(P.brass, shoulder + 4, shV - 2, hip - 6, hipV + 3, .45)
  for(let i=0;i<3;i++){
    const a=shoulder+1-i*2.4,b=shV-7-i*2.38
    line(P.ink,a-1,b+.6,a+1,b-1.5,1)
    line(P.brass,a-1,b+1,a+1,b-.9,.69)
    stud(P.gold,a-1,b+1,.54)
  }
  line(P.ink, hip - 6, hipV + 2, hip + 5, hipV + .5, 2.1)
  line(P.leather, hip - 6, hipV + 2, hip + 5, hipV + .5, 1.25)
  stud(P.brass, hip + 1.8, hipV + 1, 2.2, 1.85)
  stud(P.ink, hip + 1.8, hipV + 1, 1.05, .85)
  line(P.gold,hip+.45,hipV+2.3,hip+2.25,hipV+2.55,.44)
  line(P.gold,hip+1.75,hipV+1,hip+4,hipV+.8,.45)
  shape(P.far, hip - 7, hipV + 2, hip - 2, hipV + 1, hip - 3, hipV - 4, hip - 8, hipV - 3)
  line(P.leather, hip - 7, hipV + 1, hip - 3, hipV, .95)
  stud(P.gold, hip - 5, hipV - .6, .68)
  if (!pistolOut) {
    line(P.ink, hip - 7, hipV + 1, hip - 13, hipV + 4, 1.7, 1.4)
    line(P.leather, hip - 7, hipV + 1, hip - 13, hipV + 4, 1.15, .88)
    line(P.plate, hip - 13, hipV + 3, hip - 14, hipV + 5, .58)
    line(P.brass, hip - 9, hipV + 1, hip - 8, hipV + 3, .55)
  }
  // Red glass ampoule held in a brass cage.
  stud(P.ink, hip - 4, hipV - 3, 2.0, 2.9)
  stud(P.sash, hip - 4, hipV - 3, 1.38, 2.3)
  line(P.brass, hip - 5, hipV - 5, hip - 3, hipV - 5, .5)
  line(P.gold, hip - 5, hipV - 1, hip - 3, hipV - 1, .52)
  line(P.bone, hip - 4.6, hipV - 2, hip - 4.6, hipV - 3, .38)

  const x = shoulder, y = shV
  shape(P.velvet,x+5,y+1,x-1,y+4,x-10,y+6,x-8,y+3,x-16,y-2,
    x-12,y-1,x-17,y-6,x-7,y-5,x+1,y-3)
  line(P.brass,x-9,y+5,x-5,y+1,.6)
  // Turn the wine-coloured collar up behind the jaw. The lower fold
  // crosses the breastplate and meets a single brass fastening.
  shape(P.lining, x-8,y+5, x-1,y+2, x+7.5,y+3, x+8.5,y-.4,
    x+4.5,y-3.8, x+.5,y-5.8, x-2.5,y-2, x-7,y+.8)
  shape(P.sash, x-7,y+4, x+1,y+.6, x+7.8,y+2, x+7,y-.9,
    x+2,y-2.6, x-2,y-.9, x-6,y+.3)
  shape(P.sash, x-1,y-2.2, x+5,y-3, x+8,y-1.5, x+4,y-4, x+1,y-5)
  line(P.brass,x+1,y-2.1,x+3.5,y-4.2,.55)
  stud(P.gold,x+2,y-3,.7)
  if (portrait) {
    line(P.lining,x+1.5,y-.3,x+6.7,y+.4,.46,.2)
    line(P.ink,x+3.5,y-4.8,x+7,y-2.65,.31)
  }

  // The brim, plume and face pivot together about the collar.
  const pitch=portrait?0:round(pose.pitch*32)/32
  const ax=round(neck*k)/k, ay=round((y+3.6)*k)/k
  const hx=ax*cos(pitch)-ay*sin(pitch), hy=ay*cos(pitch)+ax*sin(pitch)
  fig.reframe({rot:e.d*pitch})
  const face = (p,...v) => {
    for(let i=0;i<v.length;i+=2){v[i]+=hx; v[i+1]+=hy}
    poly(fig,p,...v)
  }
  face(P.ink,-6,10,4,11,5,6,3,1,-2,.1,-5,2,-7,-.5,-6,4,-9,2)
  face(P.edge,-6,9,-3,7,-4,3,-7,1,-5,5,-8,4)
  // Swept heron plume. Offset the split flights from the central shaft.
  const flutter = wind*.75-lag*.85
  face(P.edge,-4,12,-10,19,-16,20+flutter,-23,17+flutter,-26,14+flutter,
    -19,16+flutter,-21,14+flutter,-14,16,-15,14,-11,15)
  face(P.bone,-6,14,-11,20,-16,21+flutter,-20,20+flutter,-24,17+flutter,
    -17,19+flutter,-19,17+flutter,-13,18,-14,16,-11,17)
  face(P.glint,-8,16,-12,19,-17,20+flutter,-13,20.6,-10,19.4)
  face(P.bone,-9,17,-17,18+flutter,-24,14+flutter,-29,10+flutter,
    -24,12+flutter,-26,11+flutter,-19,13+flutter,-21,12+flutter,-15,13.5+flutter)
  face(P.iron,-7,15,-14,14+flutter,-20,12+flutter,-23,9+flutter,
    -17,11+flutter,-18,9+flutter,-12,12+flutter)
  face(P.glint,-7,15,-15,17+flutter,-24,14+flutter,-16,18+flutter,-12,17+flutter)
  face(P.edge,-8,17,-14,19+flutter,-20,18+flutter,-14,18+flutter)
  if (portrait) {
    for (let i=0;i<4;i++) {
      line(P.edge,hx-15-i*2,hy+16.9-i*.6+flutter,hx-14-i*2,hy+14.5-i*.65+flutter,.32,.16)
    }
  }
  face(P.velvet,-8,10,-6,15,-1,17.5,3.5,16,5,10,9,7,-1,8)
  face(P.silk,-6,14,-1,17.4,3,16,.2,15,-2,15,-3,12)
  face(P.lining,-7,13,5,11,6.5,8,-7,10)
  line(P.edge,hx-4,hy+16.2,hx+1,hy+17.2,.63,.48)
  line(P.brass,hx-2,hy+14.5,hx+4,hy+13,.57,.4)
  face(P.ink,-14,16,-5,12,6,9.2,12,6.65,5,6.8,-5,8,-11,11)
  face(P.velvet,-14,16,-5,12.7,7,9,11,7.4,.5,8.7,-9,10.5)
  line(P.brass,hx-13,hy+15.5,hx-4,hy+12.4,.56)
  line(P.edge,hx-4,hy+12.4,hx+10,hy+8,.87,.59)
  line(P.plate,hx-1,hy+11.7,hx+5.8,hy+9.6,.56,.42)
  if (portrait) {
    for(let i=0;i<6;i++) stud(P.brass,hx-1+i*1.8,hy+10-i*.56,.37)
  }
  face(P.brass,-7,12,-5,13,-4,17,-3,13,0,12,-3,11,-4,8.2,-5,11)
  stud(P.gold,hx-4,hy+12,1.2,1.35)
  stud(P.glint,hx-4.4,hy+12.5,.62)

  if (portrait) {
    stud(P.lining,hx-4,hy+12,.8,1)
    stud(P.glint,hx-4.2,hy+12.5,.3)
  }

  fig.reframe({rot:0})

  // Bind the arm and the weapon to a common grip.
  const arm = portrait ? x - 4.2 : pose.arm
  const handU = portrait ? lean + 10.1 : pose.grip
  const handV = portrait ? shV - 15.8 : pose.gripV
  fig.limb(arm, y - 2, handU, handV, 10.9, 10.5, -1, 2.1*k, 1.7*k, 1.4*k, P.sleeve)
  const {ju:elbow, jv:elbowV, eu:grip, ev:gripV} = fig.joint
  // The vambrace is a tapered steel shell over the glove. Keep the
  // polished bevel on the outside of the arm through the entire swing.
  const du=grip-elbow, dv=gripV-elbowV
  const foreLen=Math.hypot(du,dv)||1
  const nx=-dv/foreLen,ny=du/foreLen
  const bracer=(part,...path)=>{
    for(let i=0;i<path.length;i+=2){
      const q=path[i],r=path[i+1]
      PU[i>>1]=elbow+du*q+nx*r
      PV[i>>1]=elbowV+dv*q+ny*r
    }
    fig.poly(PU,PV,path.length>>1,part)
  }
  limbSegment(fig,arm,y-2,elbow,elbowV,PROF_H_UARM,P.sleeve,P.silk)
  // The elbow cup overlaps the mail and closes the gap below the pauldron.
  const midU=(arm+elbow)*.5,midV=(y-2+elbowV)*.5
  line(P.iron,midU-2.2,midV,elbow-2.4,elbowV,1.24,.65)
  line(P.brass,elbow-2.85,elbowV+.6,elbow-1,elbowV-1.75,.61)
  stud(P.iron,elbow,elbowV,3.6,3.24)
  stud(P.edge,elbow-2.27,elbowV-.5,.94)
  limbSegment(fig,elbow,elbowV,grip,gripV,PROF_H_FARM,P.boot)
  bracer(P.ink,-.24,3.6,.16,3.1,.79,2.1,.92,-2.4,.29,-3.05,-.1,-2.55)
  bracer(P.iron,-.15,3,.24,2.6,.81,1.25,.78,-.9,.33,-2.35,.05,-2)
  bracer(P.plate,-.14,3,.36,2.7,.77,1.4,.39,.9,.05,.36)
  bracer(P.edge,.01,.85,.42,1.1,.72,.48,.22,.18)
  bracer(P.ink,.1,-.42,.27,-.32,.63,.13,.31,-1.17)
  bracer(P.silk,.17,-1.13,.28,-1.3,.64,-.7,.52,-1.51,.25,-1.78)
  bracer(P.glint,-.1,2.85,.36,2.8,.24,2.18,.02,1.9)
  bracer(P.brass,.05,3.45,.13,3,.25,-2.71,.16,-2.83)
  bracer(P.brass,.65,2.4,.74,2.23,.83,-2.46,.72,-2.6)
  stud(P.gold,elbow+du*.21,elbowV+dv*.21,.74)
  bracer(P.edge,.31,1.78,.54,1.68,.68,.7,.37,.95)
  bracer(P.glint,.23,2.88,.49,2.23,.46,1.89,.26,2.24)
  stud(P.far,grip,gripV,2.16,2.35)

  // Overlapping lames, curved like the flights of the hat feather.
  const px=arm-1.6,py=y-1.35+(portrait?0:clamp((gripV-y+10)*.13,-1,2.5))
  const plate=(part,...points)=>{
    for(let i=0;i<points.length;i+=2){
      PU[i>>1]=px+points[i]
      PV[i>>1]=py+points[i+1]
    }
    fig.poly(PU,PV,points.length>>1,part)
  }
  plate(P.ink,-8,1,-4,3,1,3,6,0,5,-6,2,-9,-4,-10,-3,-8,-9,-8,-6,-5,-11,-4)
  for(let i=2;i>=1;i--){
    const v=py-2.34*i
    splineRibbon(fig,[[px-9+i*.45,v-1.9-i*.6,.3,.3],
      [px-5,v-.5,1.95,1.55],[px-.5,v-.54,1.79,1.6],
      [px+4,v+1.35,1.18,1.32]],P.iron,4)
    line(P.edge,px-6,v-.88,px-1,v-1.62,.53)
    line(P.brass,px-1,v-1.68,px+3.86,v+.79,.49)
  }
  plate(P.ink,-11,1,-6,2,-3,4.6,1,4.1,5,2,5.6,-1,3,-4,-2,-5,-8,-3)
  plate(P.iron,-10,.65,-5,1.82,-2.5,3.8,1,3.5,4.5,1.5,5,-.6,2.8,-3,-2,-4,-7,-2.8)
  plate(P.plate,-9,1,-5.2,2,-2,3.85,1,3.4,4,1.5,1.5,1,-2,2,-5,.7)
  plate(P.silk,-6,.25,-1,1,3,-.55,1,-2,-4,-2)
  line(P.glint,px-4,py+2.3,px-.4,py+3.5,.55,.38)
  line(P.brass,px-7,py-2.6,px-2,py-3.74,.6)
  line(P.gold,px-2,py-3.74,px+3.8,py-2.1,.58)
  if(portrait) {
    plate(P.edge,-8.5,.7,-5.4,1.5,-2,3,-3,2,-6.8,.76)
    plate(P.glint,-2.6,2.76,-.6,3.68,2.24,2.8,.3,2.9)
  }
  // A red enamel tear held in an open gold quatrefoil.
  plate(P.ink,-4,0,-2.2,.85,-1,3,0,1,2,0,.1,-1,-1,-4,-2,-1)
  plate(P.gold,-4,.3,-1.7,.73,-1,3.55,-.4,.74,2,.1,-.2,-.5,-1,-3.9,-1.8,-.47)
  stud(P.lining,px-1,py,1.25,1.63)
  stud(P.crimson,px-1.1,py+.45,.73)
  stud(P.brass,px+3.5,py-.24,1.25)
  if(!portrait&&e.attire&&e.attire!=='hunter'){
    if(e.attire==='inquisitor'){
      for(let j=0;j<3;j++){
       const u=px-j*3,v=py-2*j
       shape(P.plate,u-8,v-6,u-3,v+4,u+4,v+3,u+7,v-3,u,v-5)
       line(P.brass,u-8,v-6,u-3,v+4,.72);line(P.glint,u-3,v+4,u+4,v+3,.52)
       stud(P.ink,u,v,1.4);stud(P.gold,u,v,.79)
      }
    }else if(e.attire==='charnel'){
      for(let i=0;i<5;i++){
       const u=px-i*2,v=py-i
       line(P.ink,u,v,u-5,v-8,2,.48);line(P.bone,u,v,u-5,v-8,1.4,.27)
       stud(P.brass,u,v,1.1)
      }
    }else{
      const silk=e.attire==='choir'?P.bone:P.crimson
      for(let i=0;i<3;i++){
       const u=px-2*i,v=py-3*i
       splineRibbon(fig,[[u+4,v,2.2],[u-7,v+1,2.5],[u-16,v+wind*2,1.4],[u-23-i*3,v+4+wind2*3,.12]],silk,4)
       stud(P.brass,u+4,v,1.6);stud(P.gold,u+4,v,.65)
      }
    }
  }
  if(portrait){
    stud(P.glint,px-1.4,py+.8,.36)
    line(P.brass,px-6,py-.6,px-3.2,py-1.9,.4)
    line(P.brass,px-3.2,py-1.9,px-2.5,py-1.25,.34)
    stud(P.gold,px+3.35,py+.12,.53)
    for(let i=0;i<3;i++)stud(P.brass,px-4+i*1.35,py-5+.15*i,.46)
    bracer(P.gold,.35,-.22,.57,.15,.45,-.5)
  }

  // Place final face details after shading. Grid rotations are clockwise,
  // while mask rotation uses a positive-up local axis.
  finishSculpt(fig, () => {
    paintMask(fig, portrait ? MASK_HUNTER_PORTRAIT_HEAD : MASK_HUNTER_HEAD, tmap, ax, ay, -pitch, 1, false)
    addBounceRim(fig, [P.velvet, P.back], fig.info.key0[P.velvet] + 3, 3)
    addBounceRim(fig, [P.sash, P.lining], fig.info.key0[P.sash] + 3, 3)
  })

  fig.at(offU, offV, PT); offX = PT[0]; offY = PT[1]
  fig.at(grip, gripV, PT); gripX = PT[0]; gripY = PT[1]
  fig.at(px, py, PT); pxX = PT[0]; pxY = PT[1]
  if (sigLen > 0) {
    cache.a0 = offX; cache.a1 = offY
    cache.a2 = gripX; cache.a3 = gripY
    cache.a4 = pxX; cache.a5 = pxY
    sigStore(cache.sig, sigLen)
    cache.valid = true
  }
  }

  const rx = round(e.x), ry = round(e.y)
  const z = ghost ? 0.405 : 0.35
  const smode = stampMode(e.flash > 0, ghost)
  drawFig(r, fig, alt, rx, ry, z, e.flash > 0, ghost)

  const b = r.batch
  const rec = !portrait && !ghost
  if (rec) lastHunterStampCount = 0

  if(e.wpn===4&&e.ext&&!portrait&&!shoot&&!climb&&(m==='idle'||m==='swing'||m==='step'||m==='execute')){
    const offSp = relic(4, 25)
    const offAng = m==='swing'?-.84-wAng*.45:m==='execute'?1.2-wAng*.9:.64
    stampRot(b,offSp,rx+offX,ry+offY,offAng,e.d,z-.001,smode)
    stamp(b,pistolHand,rx+offX,ry+offY,e.d,z-.002,smode)
    if (rec) {
      recordHunterStamp(offSp, offX, offY, offAng, true, -.001)
      recordHunterStamp(pistolHand, offX, offY, 0, false, -.002)
    }
  }else if (pistolOut) {
    const gAng=portrait ? .81 : pose.pistol
    const gunSp=portrait?PORTRAIT_PISTOL:WP_PISTOL
    const handSp=portrait?portraitPistolHand:pistolHand
    stampRot(b,gunSp,rx+offX,ry+offY,gAng,e.d,z-.001,smode)
    stamp(b,handSp,rx+offX,ry+offY,e.d,z-.002,smode)
    if (rec) {
      recordHunterStamp(gunSp, offX, offY, gAng, true, -.001)
      recordHunterStamp(handSp, offX, offY, 0, false, -.002)
    }
  }

  if (!climb) {
    const wp = portrait ? WP_PORTRAIT_CLEAVER
      : e.wpn>=2 ? relic(e.wpn,pose.length,e.wpn===2&&m!=='swing'?round(6+2*sin(t*.12)):0)
      : (isBlade ? SWORD_FORMS : SAW_FORMS)[pose.lock]
    stampRot(b, wp, rx + gripX, ry + gripY, wAng, e.d, z - 0.004, smode)
    if (rec) recordHunterStamp(wp, gripX, gripY, wAng, true, -0.004)
    if (!portrait && pose.brace) {
      stampRot(b,hunterFist,rx+offX,ry+offY,wAng,e.d,z-.005,smode)
      if (rec) recordHunterStamp(hunterFist, offX, offY, wAng, true, -0.005)
    }
    if(!portrait&&m==='swing'){
      drawStrike(b,e,rx+pxX,ry+pxY,rx+gripX,ry+gripY,z,smode)
    }else{
      const fistSp = portrait?portraitFist:hunterFist
      stampRot(b,fistSp,rx+gripX,ry+gripY,wAng,e.d,z-.006,smode)
      if (rec) recordHunterStamp(fistSp, gripX, gripY, wAng, true, -0.006)
    }
  }
}

// Street procession and crypt beasts share forged fittings, organic sculpted contours,
// and row-sculpted 1:1 focal heads/jaws/cages directly on SculptGrid!
function buildEnemy(size,root,coat,trim) {
  const fig=createFigure({size,root,march:22,maxRects:5200,outline:INK,selout:true,light:[-.58,-.82],
    parts:{
      dark:{ramp:R_COAT,dim:1,seam:false},
      far:{ramp:R_LEATHER,dim:1,seam:false},
      pants:{ramp:R_COAT,base:3,seam:false},
      hide:{ramp:R_HIDE,base:2,seam:false},
      hideLit:{ramp:R_HIDE,base:3,seam:false},
      muscle:{ramp:R_SKIN,base:3,seam:false},
      boot:{ramp:R_LEATHER,base:3,finish:'gloss',seam:false},
      coat:{ramp:coat,base:2,seam:false},
      folds:{ramp:coat,base:3,seam:false},
      trim:{ramp:trim,base:3,seam:false},
      blood:{ramp:R_WINE,base:2,seam:false},
      fur:{ramp:R_FUR,base:2,seam:false},
      furFar:{ramp:R_FUR,dim:1,seam:false},
      strap:{ramp:R_LEATHER,base:3,seam:false},
      mail:{ramp:R_STEEL,base:3,finish:'metal',seam:false},
      silver:{ramp:R_STEEL,base:4,finish:'metal',seam:false},
      gold:{ramp:R_BRASS,base:3,finish:'gloss',seam:false},
      ivory:{ramp:R_BONE,base:4,seam:false},
      thread:{ramp:[R_BRASS[4]],flat:true},
      ash:{ramp:[R_BONE[3]],flat:true},
      white:{ramp:[R_BONE[5]],flat:true},
      ink:{ramp:[INK],flat:true},
      fire:{ramp:[0xff681e],flat:true},
      hot:{ramp:[0xffedd2],flat:true},
      glow:{ramp:[0xffcc58],flat:true},
    }})
  const P=fig.part
  const tmap=buildToneMap(fig,{
    coat:P.dark, wine:P.blood, leather:P.boot, skin:P.muscle,
    fur:P.fur, hide:P.hide, steel:P.mail, brass:P.gold, bone:P.ivory,
    ember:P.fire, hot:P.hot, eye:P.glow
  })
  const cut=poly.bind(null,fig)
  const line=(p,x,y,u,v,w=.58,end=w)=>fig.capsule(x,y,u,v,w,end,p)
  const dot=(p,x,y,w=1,h=w)=>fig.ellipse(x,y,w,h,p)
  function rivet(x,y,r=1.65) {
    dot(P.ink,x,y,r+.4);dot(P.gold,x,y,r)
    dot(P.thread,x-.35,y+.45,.72)
  }
  function chain(x,y,u,v,sag,n) {
    for(let i=0;i<=n;i++){
      const q=i/n,bx=x+(u-x)*q,by=y+(v-y)*q-sin(q*PI)*sag
      if(i%2)line(P.ash,bx,by+.7,bx,by-.7,.58)
      else {dot(P.gold,bx,by,1.42,1.68);dot(P.ink,bx,by,.73,.88)}
    }
  }
  return {fig,alt:makeAltPalettes(fig),P,tmap,cut,line,dot,rivet,chain}
}

const procession={
  torch:buildEnemy([140,108],[70,94],R_LEATHER,R_BRASS),
  saw:buildEnemy([140,108],[70,94],R_BONE,R_LEATHER),
  fork:buildEnemy([140,108],[70,94],R_FUR,R_BONE),
  rifle:buildEnemy([140,108],[70,94],R_COAT,R_LEATHER)
}
const arms={torch:WP_TORCH,saw:WP_MOB_CLEAVER,fork:WP_PITCHFORK,rifle:WP_MUSKET}
const headMasks={torch:MASK_TORCH_HEAD,saw:MASK_SAW_HEAD,fork:MASK_FORK_HEAD,rifle:MASK_RIFLE_HEAD}

const PROF_MOB_THIGH = [[0, 3.6, 3.2, 0], [0.4, 3.4, 3.0, 0.3], [1, 2.5, 2.3, 0]]
const PROF_SAW_THIGH = [[0, 4.6, 4.2, 0], [0.4, 4.4, 3.9, 0.4], [1, 3.2, 2.9, 0]]
const PROF_MOB_SHIN  = [[0, 2.7, 2.5, 0], [0.35, 2.6, 3.0, -0.4], [1, 1.9, 1.7, 0]]
const PROF_MOB_UARM  = [[0, 3.4, 3.1, 0], [0.45, 3.1, 2.8, 0.3], [1, 2.4, 2.2, 0]]
const PROF_SAW_UARM  = [[0, 4.8, 4.4, 0], [0.42, 4.6, 4.0, 0.5], [1, 3.5, 3.1, 0]]
const PROF_MOB_FARM  = [[0, 2.6, 2.4, 0], [0.3, 2.7, 2.3, 0.25], [1, 1.9, 1.7, 0]]
const PROF_SAW_FARM  = [[0, 3.8, 3.4, 0], [0.3, 4.1, 3.6, 0.4], [1, 2.6, 2.3, 0]]

function drawHuntsman(r,e,t,lightDir){
  const type=e.type,kit=procession[type]
  const {P,fig,tmap,line,dot,rivet,chain}=kit
  const saw=type==='saw', fork=type==='fork', rifle=type==='rifle', torch=type==='torch'
  const p=e.pose
  const {x,y,hip,waist,angle,hand,height,stride,arm}=p
  const broad=saw?9:6.2
  const flutter=sin(p.time*.104+e.home)*1.5+abs(stride)*3+p.drag*.84
  const hem=hip-(fork?22:rifle?19:16)-flutter
  const long=fork||rifle
  const support=12-9*p.work-3*max(0,p.twist)
  const farU=long?hand+cos(angle)*support:x+12+3*p.twist
  const farV=long?height+sin(angle)*support:y-17-5*p.twist+2*stride
  const deadCinder=e.act==='dead'&&e.age>24
  const ent=e._ent||e
  const rx=round(e.x),ry=round(e.y),mode=stampMode(e.flash>0,false)
  let cache=ent._dlCache
  if(!deadCinder){
    TMP_SIG[0]=lightDir?round(lightDir[0]*20):-12
    TMP_SIG[1]=lightDir?round(lightDir[1]*20):-16
    TMP_SIG[2]=e.d
    TMP_SIG[3]=round(x*2);TMP_SIG[4]=round(y*2);TMP_SIG[5]=round(hip*2);TMP_SIG[6]=round(waist*2)
    TMP_SIG[7]=round(hand*2);TMP_SIG[8]=round(height*2);TMP_SIG[9]=round(arm*2)
    TMP_SIG[10]=round(p.front*2);TMP_SIG[11]=round(p.back*2);TMP_SIG[12]=round(p.lift*2);TMP_SIG[13]=round(p.heel*2)
    TMP_SIG[14]=round(p.toe*10);TMP_SIG[15]=round(p.spur*10)
    TMP_SIG[16]=round(farU*2);TMP_SIG[17]=round(farV*2)
    TMP_SIG[18]=round(flutter*2);TMP_SIG[19]=round(p.pitch*32)
    TMP_SIG[20]=torch?round(sin(p.time*.18)*1.1):0
    TMP_SIG[21]=(torch||fork)?round((hip-4+stride*1.2-p.drag*.6)*2):0
    if(cache&&cache.valid&&sigMatches(cache.sig,22)){
      drawList(r,cache,fig.colors,kit.alt,rx,ry,.38,e.flash>0,false)
      if(e.act==='dead'&&e.age>30)return
      const gx=rx+round(cache.gripX),gy=ry+round(cache.gripY)
      stampRot(r.batch,e.variant==='cantor'?VOTIVE_BELL:arms[type],gx,gy,angle,e.d,.375,mode)
      stamp(r.batch,GRIP,gx,gy,e.d,.372,mode)
      if(long)stamp(r.batch,GRIP,gx+e.d*cos(angle)*support,gy-sin(angle)*support,e.d,.372,mode)
      if(torch){
        const fl=ent._flame||(ent._flame=[0,0])
        fl[0]=gx+round(e.d*cos(angle)*20);fl[1]=gy-round(sin(angle)*20)
        e.flame=fl
      }
      return
    }
  }else if(cache){
    cache.valid=false
  }

  applyLight(fig,lightDir)
  fig.begin({turn:e.d})

  // Weighted back coat drape.
  clothDrape(fig,
    [[x-6,y+1],[hip,waist+2],[hip+5,waist]],
    [[hem-2,8+flutter],[hem+8,5.5+flutter],[hip-3,9],[hip+3,8]],
    {base:P.dark,dark:P.ink,lit:P.coat},2,1.0
  )

  // Anatomical contoured legs & shaped riding boots!
  for(const s of [-1,1]){
    const near=s>0
    const foot=near?p.front:p.back, up=near?p.lift:p.heel
    const toe=near?p.toe:p.spur
    const len=fork?13.6:saw?11.4:12.3
    fig.limb(hip+s*2,waist,foot,up+3,len,len,1,2.6,2.0,1.5,near?P.pants:P.dark)
    const {ju:k,jv:l,eu:u,ev:v}=fig.joint
    limbSegment(fig,hip+s*2,waist,k,l,saw?PROF_SAW_THIGH:PROF_MOB_THIGH,near?P.pants:P.dark)
    const leather=near?P.boot:P.far
    limbSegment(fig,k,l,u,v,PROF_MOB_SHIN,leather)
    const tx=u+5.6*cos(toe),ty=v+5.6*sin(toe)
    splineRibbon(fig,[[u-2.5,v+.4,1.6,2.8],[u+1,v-.5,1.8,2.3],[tx-.8,ty-1.6,1.2,1.3]],leather,3)
    line(P.ink,u-2,v-2.9,tx-.5,ty-2.9,.6)
    if(near){
      line(P.strap,k-3,l,k+2,l-1,1.4)
      line(P.gold,k-2,l-2,k+2,l-3,.55)
      if(saw)dot(P.mail,k+.8,l+1,3.3,2.9)
    }
  }

  // Far arm (brace hand on long weapons, curved knotted hand on torch/saw).
  fig.limb(x+4,y-2,farU,farV,12,11,-1,2.6,2.0,1.6,P.far)
  limbSegment(fig,fig.joint.ju,fig.joint.jv,fig.joint.eu,fig.joint.ev,PROF_MOB_FARM,P.far)
  if(!long) {
    dot(P.hide,fig.joint.eu,fig.joint.ev,2.4,2.6)
    for(let j=0;j<3;j++)line(P.ash,fig.joint.eu+j-1,fig.joint.ev,fig.joint.eu+j,fig.joint.ev-3.5+j*.5,.58,.36)
  }

  // Individual sculpted back silhouettes (curved fur pelt, meat hooks, sniper cape, hunched burlap cowl)!
  if(saw){
    for(let i=0;i<2;i++){
      const a=x-11+i*5,b=y+6+i*3
      splineRibbon(fig,[[a+3,b-6,1.3,1.1],[a,b+5,1.2,1.0],[a-4.5,b+5.5,.85,.7],[a-5.5,b+1.5,.55,.45]],P.mail,2)
    }
    curvedMuscle(fig,[[x-9,y+4,5.0,4.6],[x-1,y+3,6.6,6.0],[hip+3,waist+2,6.8,6.2]],P.hide,P.hideLit)
  }else if(fork){
    furLock(fig,x-6,y+3,PI*0.92,16,5.4,0.28,P.fur,P.coat,P.furFar)
    furLock(fig,x-7,y-1,PI*1.04,15,4.8,0.24,P.fur,P.ash,P.furFar)
    furLock(fig,x-6,y-5,PI*1.16,12,4.0,0.20,P.furFar,P.fur)
  }else if(rifle){
    // Swept weathered leather sniper cape & powder-flask pack!
    clothDrape(fig,[[x-4,y+3],[x-13,y+1]],[[x-21,y-9],[x-10,y-10]],{base:P.trim,dark:P.far,lit:P.boot,trim:P.gold},2,1.0)
    splineRibbon(fig,[[x-11,y+1,3.2,3.0],[x-11,y-10,3.4,3.2]],P.strap,2)
    line(P.gold,x-14,y-1,x-14,y-9,.6)
  }else{
    // Ragged multi-layered penitent burlap shoulder cowl!
    clothDrape(fig,[[x-4,y+5],[x-14,y+2]],[[x-19,y-10],[x-9,y-8]],{base:P.coat,dark:P.dark,lit:P.folds,trim:P.gold},2,1.4)
  }

  // Weighted tailored torso coat / butcher apron / sexton cassock!
  const edge=saw?10:fork?5:rifle?15:9
  clothDrape(fig,
    [[x-broad,y+1],[x,y+1],[x+broad,y]],
    [[hem+3,edge+flutter],[hip-3,edge-1],[hip+3,edge+1],[hip+broad-1,edge+2]],
    {base:P.coat,dark:P.dark,lit:P.folds,trim:rifle||fork?P.gold:0},3,1.1
  )
  if(torch){
    clothDrape(fig,[[hip-4,waist-1],[hip+2,waist-2]],[[hip-5,edge+1],[hip+1,edge+3]],{base:P.ivory,dark:P.ash,trim:P.gold},1,0.8)
  }
  if(saw){
    // Bloodied leather butcher apron with curved fold shadows.
    clothDrape(fig,[[hip-6,waist+1],[hip+6,waist]],[[hip-5,10],[hip+5,11]],{base:P.blood,dark:P.ink},2,1.2)
    line(P.strap,x-5,y+1,hip+4,waist+1,1.4)
    line(P.strap,x+6,y,hip-5,waist+3,1.4)
  }else{
    line(P.trim,x+5,y-1,hip-5,waist+1,1.8)
    line(P.gold,x+6,y-1,hip-4,waist+1,.58)
    if(rifle)for(let j=0;j<4;j++)line(P.thread,x+2-j*2,y-6-j*2,x+4-j*2,y-8-j*2,.62)
  }
  line(P.ink,hip-7,waist+1,hip+broad,waist,2.1)
  line(P.strap,hip-7,waist+1,hip+broad,waist,1.35)
  rivet(hip+3,waist,2.1)
  if(fork||torch)chain(hip-7,waist,hip+3,waist-1,5,8)
  if(torch||fork){
    const b=hip-4+stride*1.2-p.drag*.6
    line(P.gold,hip-4,waist-6,b,waist-13,.72)
    line(P.thread,b-2,waist-8,b+2,waist-8,.54)
  }else{
    splineRibbon(fig,[[hip-9,waist-1,3.2,3.0],[hip-4,waist-2,2.8,2.8]],P.strap,2)
    rivet(hip-6,waist-2,1.05)
  }
  splineRibbon(fig,[[x-6,y+1,2.6,2.4],[x+6,y,2.4,2.2]],rifle?P.blood:P.trim,2)

  // Sweeping trailing head accessories (butcher hood straps, rifleman curved shako feather!).
  const headX=x+(saw?4:3),headY=y+2
  const pitch=round(p.pitch*32)/32
  if(saw){
    splineRibbon(fig,[[headX-7,headY+7,1.0,0.9],[headX-14,headY+4,0.6,0.5]],P.strap,2)
    splineRibbon(fig,[[headX-7,headY+5,0.9,0.8],[headX-13,headY+1,0.5,0.4]],P.strap,2)
  }else if(rifle){
    furLock(fig,headX-6,headY+13,PI*0.92,16,3.2,0.45,P.dark,P.ash,P.ink)
  }

  // Anatomical sculpted near weapon arm + curved pauldron!
  fig.limb(arm,y-2,hand,height,11.8,11.5,-1,2.6,2.1,1.6,saw?P.muscle:P.folds)
  const {ju:el,jv:ev,eu:grip,ev:gv}=fig.joint
  limbSegment(fig,arm,y-2,el,ev,saw?PROF_SAW_UARM:PROF_MOB_UARM,saw?P.muscle:P.coat,saw?P.hideLit:P.folds)
  limbSegment(fig,el,ev,grip,gv,saw?PROF_SAW_FARM:PROF_MOB_FARM,saw?P.hide:P.strap,saw?P.muscle:P.trim)
  const dx=grip-el,dy=gv-ev
  for(const q of [.52,.8]){
    const cx=el+dx*q,cy=ev+dy*q
    line(fork?P.ivory:P.mail,cx-dy*.23,cy+dx*.23,cx+dy*.23,cy-dx*.23,.72)
  }
  if(saw){
    dot(P.hide,arm,y-2,6.4,5.0)
    line(P.strap,arm+2,y+2,arm-1,y-8,1.1)
    line(P.blood,arm-4,y+2,arm-1,y-2,.7,.35)
    rivet(arm,y-4,1.5)
  }else{
    splineRibbon(fig,[[arm-6,y-3,2.5,2.3],[arm-1,y+1,3.0,2.6],[arm+4.5,y-2,2.4,2.2]],rifle?P.gold:fork?P.mail:P.trim,3)
    if(rifle)for(let i=0;i<5;i++)line(P.gold,arm-5+i*2,y-4,arm-6+i*2,y-8,.62,.3)
    rivet(arm+1,y-2,1.6)
  }

  // Post-classify hand-sculpted 1:1 head + subtle cloth bounce rims!
  finishSculpt(fig,()=>{
    paintMask(fig,headMasks[type],tmap,headX,headY+(fork?1.5:0.5),pitch,1,true)
    if(torch){
      // Animate tiny dancing votive candle flame tips on the crooked crown!
      const sw=sin(p.time*.18)*1.1
      paintCluster(fig,headX+sw,headY+19,fig.info.key0[P.glow],2,1,false)
    }
    addBounceRim(fig,[P.coat,P.dark],fig.info.key0[P.folds]+2,3)
  })

  fig.at(grip,gv,PT)
  if(!deadCinder){
    if(!cache)cache=ent._dlCache=makeDLCache(max(512,fig.G.list.n))
    copyListInto(fig.G.list,cache)
    cache.gripX=PT[0];cache.gripY=PT[1]
    sigStore(cache.sig,22)
    cache.valid=true
  }
  drawEnemy(r,e,kit,rx,ry,.38)
  if(e.act==='dead'&&e.age>30)return
  const gx=rx+round(PT[0]),gy=ry+round(PT[1])
  stampRot(r.batch,e.variant==='cantor'?VOTIVE_BELL:arms[type],gx,gy,angle,e.d,.375,mode)
  stamp(r.batch,GRIP,gx,gy,e.d,.372,mode)
  if(long)stamp(r.batch,GRIP,gx+e.d*cos(angle)*support,gy-sin(angle)*support,e.d,.372,mode)
  if(torch){
    const fl=ent._flame||(ent._flame=[0,0])
    fl[0]=gx+round(e.d*cos(angle)*20);fl[1]=gy-round(sin(angle)*20)
    e.flame=fl
  }
}

// Father Valen, first phase — imposing blindfolded ecclesiastical duelist (~75px).
// Weighted curved cassock & split ivory stole with gold thorn embroidery, crisp row-sculpted
// blindfolded face with weathered planes & layered beard locks, Broken Sun Medallion,
// anatomical limbs with layered plate, and forged transforming axe & blunderbuss with shaped grips.
const VALEN_P1 = (() => {
  const fig = createFigure({
    size: [188, 144], root: [94, 126], march: 24, maxRects: 5200, outline: INK, selout: true, light: [-0.58, -0.82],
    parts: {
      cassockFar: { ramp: R_COAT, dim: 1, seam: false },
      lining:     { ramp: R_WINE, base: 2, seam: false },
      liningLit:  { ramp: R_WINE, base: 3, seam: false },
      legFar:     { ramp: R_COAT, dim: 2, seam: false },
      bootFar:    { ramp: R_LEATHER, dim: 1, seam: false },
      breeches:   { ramp: R_COAT, base: 2, seam: false },
      boot:       { ramp: R_LEATHER, base: 3, finish: 'gloss', seam: false },
      cassock:    { ramp: R_COAT, base: 2, seam: false },
      cassockHi:  { ramp: R_COAT, base: 3, seam: false },
      sleeve:     { ramp: R_COAT, base: 2, seam: false },
      leather:    { ramp: R_LEATHER, base: 3, finish: 'gloss', seam: false },
      skin:       { ramp: R_SKIN, base: 3, seam: false },
      beard:      { ramp: R_FUR, base: 2, seam: false },
      iron:       { ramp: R_STEEL, base: 3, finish: 'metal', seam: false },
      plate:      { ramp: R_STEEL, base: 4, finish: 'metal', seam: false },
      glint:      { ramp: [R_STEEL[6]], flat: true },
      edge:       { ramp: [R_STEEL[3]], flat: true },
      stole:      { ramp: R_BONE, base: 4, seam: false },
      stoleShade: { ramp: R_BONE, base: 2, seam: false },
      ivory:      { ramp: [R_BONE[5]], flat: true },
      brass:      { ramp: R_BRASS, base: 3, finish: 'gloss', seam: false },
      gold:       { ramp: [R_BRASS[4]], flat: true },
      goldHi:     { ramp: [R_BRASS[5]], flat: true },
      ink:        { ramp: [INK], flat: true },
    }
  })
  const P = fig.part
  const tmap = buildToneMap(fig, {
    coat: P.cassock, wine: P.lining, leather: P.leather, skin: P.skin,
    fur: P.beard, steel: P.iron, bone: P.stole, brass: P.brass
  })
  return { fig, alt: makeAltPalettes(fig), tmap, cache: makeSingletonCache() }
})()

// Bespoke anatomical limb profiles for human duelist proportions.
const PROF_DUEL_THIGH = [[0, 4.1, 3.8, 0], [0.35, 4.0, 3.6, 0.5], [0.75, 3.1, 2.7, 0.2], [1, 2.8, 2.5, 0]]
const PROF_DUEL_SHIN  = [[0, 2.9, 2.7, 0], [0.32, 2.9, 3.3, -0.5], [0.75, 2.2, 2.0, -0.2], [1, 2.1, 1.9, 0]]
const PROF_DUEL_UARM  = [[0, 3.8, 3.4, 0], [0.45, 3.4, 3.0, 0.3], [1, 2.6, 2.4, 0]]
const PROF_DUEL_FARM  = [[0, 2.8, 2.6, 0], [0.3, 2.9, 2.5, 0.3], [0.8, 2.2, 2.0, 0], [1, 1.9, 1.8, 0]]

function drawValen(r, e, t, lightDir) {
  const { fig, alt, tmap, cache } = VALEN_P1
  const P = fig.part
  const bp = e.pose
  const ct = bp ? bp.time : t
  const m = e.act || 'idle', f = e.age || 0, a = e.attack
  const walk = abs(e.vx || 0) > 0.2, step = e.stride || 0
  const hurt = m === 'hurt', kneel = m === 'kneel', swing = m === 'swing'
  const change = m === 'change', shoot = swing && a?.kind === 'shot'
  const prep = swing ? clamp(f / max(1, a.wind - 2)) ** 1.15 : 0
  const cut = swing ? clamp((f - a.wind + 2) / 5) : 0
  const rec = swing ? clamp((f - a.wind - 5) / 14) : 0
  const wind = sin(ct * 0.088) * 1.4 + clamp((e.gust || 0) * 0.14, -2.5, 2.5)
  const wind2 = cos(ct * 0.125)
  const breath = walk ? 0 : sin(ct * 0.052 + e.home * 0.1) * 0.65
  const shudder = change ? sin(f * 1.1) * 1.6 : 0
  const hunch = change ? clamp(f / 36) : 0

  const crouch = bp ? bp.crouch : (kneel ? 15 : change ? 8 * hunch : hurt ? 4.5
    : swing && !shoot ? (3.2 * prep + 6.2 * cut * (1 - rec * 0.45))
    : shoot ? (2.5 * prep + 3.2 * cut) : walk ? abs(sin(step)) * 2.0 : 1.0)
  const lean = bp ? bp.lean : (kneel ? 8.5 : change ? 7 * hunch + shudder : hurt ? -5.5
    : swing && !shoot ? (-6.5 * prep + 13.5 * cut * (1 - rec * 0.35))
    : shoot ? (3.5 * prep - 4.5 * cut) : walk ? 4.5 : 2.0)

  const hipV = bp ? bp.hipV : (31.5 - crouch * 0.62)
  const shV = bp ? bp.shV : (53.5 - crouch + breath * 0.55)
  const hip = bp ? bp.hip : (lean * 0.38)
  const shoulder = bp ? bp.shoulder : lean
  const neck = bp ? bp.neck : (lean + 1.8)
  const drift = bp ? (6 + bp.drift) : (walk ? 15 : 6 + abs(lean) * 0.45)

  const twoHand = e.ext && !shoot && !change && m !== 'dead'
  let wAng = bp ? bp.wAng : (twoHand ? 0.56 : 0.68)
  let handU = bp ? bp.handU : (shoulder + (twoHand ? 1.5 : 8.5))
  let handV = bp ? bp.handV : (shV - (twoHand ? 16.5 : 13.5))
  if (!bp) {
    if (swing && !shoot) {
      const rev = a.reverse
      if (rev) {
        wAng = (wAng * (1 - prep) - 1.48 * prep) * (1 - cut) + 1.38 * cut
        handU = shoulder + (4 - 9.5 * prep + 16.5 * cut)
        handV = shV - (15 + 4.5 * prep - 11.5 * cut)
      } else {
        wAng = (wAng * (1 - prep) + 2.28 * prep) * (1 - cut) - 0.78 * cut
        handU = shoulder + (4 - 11.5 * prep + 17.5 * cut)
        handV = shV - (12 - 14.5 * prep + 16.0 * cut)
      }
    } else if (shoot) {
      wAng = -0.34; handU = shoulder - 6.5; handV = shV - 14.2
    } else if (kneel) {
      wAng = -0.58; handU = shoulder + 7.5; handV = shV - 14.5
    } else if (change) {
      wAng = -0.62; handU = shoulder + 5 + shudder; handV = shV - 13.0
    }
  }
  const shNearU = shoulder - 5.0, shNearV = shV - 2.0
  {
    const dx = handU - shNearU, dy = handV - shNearV, d = Math.hypot(dx, dy) || 1
    if (d > 23.8) { handU = shNearU + dx * 23.8 / d; handV = shNearV + dy * 23.8 / d }
  }
  const shFarU = shoulder + 4.6, shFarV = shV - 2.0
  let gu = shoulder + (bp ? bp.gunReach : (shoot ? 19.5 - 4.2 * cut : 12.5))
  let gv = shV - (bp ? bp.gunDrop : (shoot ? 4.2 - 2.5 * cut : 14.5))
  if (twoHand) { gu = handU + cos(wAng) * 19.5; gv = handV + sin(wAng) * 19.5 }
  else if (!bp && kneel) { gu = shoulder + 10; gv = shV - 18 }
  else if (!bp && change) { gu = shoulder + 11 - shudder; gv = shV - 4 }
  {
    const dx = gu - shFarU, dy = gv - shFarV, d = Math.hypot(dx, dy) || 1
    if (d > 22.8) { gu = shFarU + dx * 22.8 / d; gv = shFarV + dy * 22.8 / d }
  }
  const strideS = walk ? sin(step) * 10.5 : 0
  const fBackU = bp ? bp.backX : (walk ? -strideS - 1.8 : kneel ? -9.5 : swing && !shoot ? -7.5 - 2 * cut : -7.8)
  const fFrontU = bp ? bp.frontX : (walk ? strideS + 2.6 : kneel ? 9.5 : swing && !shoot ? 8.5 + 4 * cut : 7.8)
  const fBackV = bp ? bp.backY : (walk ? max(0, -cos(step) * 5.2) : 0)
  const fFrontV = bp ? bp.frontY : (walk ? max(0, cos(step) * 5.2) : 0)
  const headPitch = round((bp ? bp.headPitch : (kneel ? 0.36 : change ? 0.28 : hurt ? -0.22 : swing && !shoot ? (-0.12 * prep + 0.18 * cut) : 0.04 * sin(ct * 0.055))) * 32) / 32

  TMP_SIG[0] = lightDir ? round(lightDir[0] * 20) : -12
  TMP_SIG[1] = lightDir ? round(lightDir[1] * 20) : -16
  TMP_SIG[2] = e.d
  TMP_SIG[3] = (walk ? 1 : 0) | (twoHand ? 2 : 0)
  TMP_SIG[4] = round(hipV * 2); TMP_SIG[5] = round(shV * 2); TMP_SIG[6] = round(hip * 2)
  TMP_SIG[7] = round(shoulder * 2); TMP_SIG[8] = round(neck * 2); TMP_SIG[9] = round(drift * 2)
  TMP_SIG[10] = round(fBackU * 2); TMP_SIG[11] = round(fFrontU * 2)
  TMP_SIG[12] = round(fBackV * 2); TMP_SIG[13] = round(fFrontV * 2)
  TMP_SIG[14] = round(handU * 2); TMP_SIG[15] = round(handV * 2)
  TMP_SIG[16] = round(gu * 2); TMP_SIG[17] = round(gv * 2)
  TMP_SIG[18] = round(headPitch * 32); TMP_SIG[19] = round(wind * 2); TMP_SIG[20] = round(wind2 * 2)

  let offX, offY, gripX, gripY
  if (cache.valid && sigMatches(cache.sig, 21)) {
    offX = cache.a0; offY = cache.a1; gripX = cache.a2; gripY = cache.a3
  } else {
  applyLight(fig, lightDir)
  fig.begin({ turn: e.d, shear: walk ? 0.045 : 0 })
  const line = (part, ax, ay, bx, by, w = 0.58, end = w) => fig.capsule(ax, ay, bx, by, w, end, part)
  const stud = (part, x, y, w, h = w) => fig.ellipse(x, y, w, h, part)

  // 1. WEIGHTED BACK CASSOCK & CRIMSON LITURGICAL LINING (organic gravity drape, zero flat triangles!).
  const hemX = hip - 26 - drift * 0.85 - wind * 1.5
  const hemY = Math.min(hipV - 5, 5.0 + drift * 0.34 + wind2 * 1.1)
  clothDrape(fig,
    [[shoulder - 7, shV - 1], [hip - 2, hipV + 4], [hip + 7, hipV + 1]],
    [[hemX - 3, hemY + 4], [hemX + 11, hemY - 1.5], [hip - 2, 5.5], [hip + 8, 9.5]],
    { base: P.cassockFar, dark: P.ink, lit: P.cassock }, 3, 1.4
  )
  clothDrape(fig,
    [[hip - 3, hipV - 1], [hip + 4, hipV - 2]],
    [[hemX + 5, hemY + 2], [hemX + 14, hemY - 0.5], [hip + 2, 8.0]],
    { base: P.lining, lit: P.liningLit, trim: P.brass }, 2, 0.8
  )

  // 2. ANATOMICAL LEGS & TAILORED RIDING BOOTS WITH CURVED STEEL KNEE POLEYNS & GREAVES!
  for (const s of [-1, 1]) {
    const far = s < 0
    const fu = far ? fBackU : fFrontU
    const fv = far ? fBackV : fFrontV
    const x0 = hip + s * 2.6
    // Solve IK via limb, then over-sculpt organic thigh, calf & contoured riding boot!
    fig.limb(x0, hipV, fu, fv + 3.2, 15.8, 15.0, 1, 2.5, 2.0, 1.5, far ? P.legFar : P.breeches)
    const { ju: kx, jv: ky, eu: u, ev: v } = fig.joint
    limbSegment(fig, x0, hipV, kx, ky, PROF_DUEL_THIGH, far ? P.legFar : P.breeches, far ? 0 : P.cassockHi)
    limbSegment(fig, kx, ky, u, v, PROF_DUEL_SHIN, far ? P.bootFar : P.boot)
    // Contoured riding boot: curved instep, distinct heel, arched sole, rounded toe!
    splineRibbon(fig, [
      [u - 2.6, v + 0.5, 1.6, 2.8],
      [u + 0.8, v - 0.3, 1.9, 2.4],
      [u + 4.4, v - 1.2, 1.5, 1.7],
      [u + 6.6, v - 2.1, 0.8, 0.9]
    ], far ? P.bootFar : P.boot, 3)
    line(P.ink, u - 2.8, v - 2.8, u + 6.2, v - 2.8, 0.62)
    if (!far) {
      // Curved steel knee poleyn & shaped shin greave hugging the calf contour.
      splineRibbon(fig, [
        [kx + 0.5, ky + 3.4, 2.4, 2.8],
        [kx + 2.2, ky + 0.2, 2.8, 2.6],
        [u + 1.4, v + 3.6, 1.7, 1.5]
      ], P.iron, 3)
      splineRibbon(fig, [
        [kx + 1.2, ky + 2.6, 1.2, 0.8],
        [kx + 2.5, ky + 0.2, 1.2, 0.7],
        [u + 1.6, v + 3.8, 0.8, 0.5]
      ], P.plate, 3)
      line(P.brass, kx - 2.6, ky - 1.4, kx + 2.6, ky - 2.2, 0.62)
      line(P.brass, u - 2.4, v + 2.2, u + 2.2, v + 1.4, 0.56)
    } else {
      line(P.brass, kx - 2.0, ky - 2.5, kx + 2.2, ky - 3.3, 0.52)
    }
  }

  // Far arm (aims flared blunderbuss OR braces 2H halberd shaft!).
  fig.limb(shFarU, shFarV, gu, gv, 12.0, 11.4, -1, 2.8, 2.2, 1.7, P.cassockFar)
  const offU=fig.joint.eu, offV=fig.joint.ev
  limbSegment(fig, fig.joint.ju, fig.joint.jv, offU, offV, PROF_DUEL_FARM, P.bootFar, P.iron)

  // 4. WEIGHTED FRONT CASSOCK DRAPE, ARMORED TORSO & HEAVY BELT!
  clothDrape(fig,
    [[shoulder - 7.5, shV + 1], [hip - 2, hipV + 2], [hip + 7.5, hipV + 1]],
    [[hemX - 2, hemY + 7], [hemX + 10, hemY + 2], [hip - 2, 11.5], [hip + 4, hipV - 4]],
    { base: P.cassock, dark: P.cassockFar, lit: P.cassockHi, trim: P.brass }, 3, 1.2
  )
  // Broad dark surcoat & sculpted curved steel cuirass breastplate.
  splineRibbon(fig, [
    [shoulder + 0.5, shV + 2, 7.6, 7.4],
    [shoulder * 0.7 + hip * 0.3 + 0.5, (shV + hipV) * 0.5, 7.2, 6.8],
    [hip + 0.5, hipV, 6.8, 6.4]
  ], P.cassock, 3)
  splineRibbon(fig, [
    [shoulder + 1.2, shV + 1.2, 5.8, 5.6],
    [shoulder + 1.4, shV - 5.2, 6.2, 5.8],
    [hip + 1.2, hipV + 5.5, 4.8, 4.6]
  ], P.iron, 3)
  splineRibbon(fig, [
    [shoulder + 2.0, shV + 0.4, 3.6, 3.2],
    [shoulder + 2.4, shV - 4.8, 3.8, 2.8]
  ], P.plate, 3)
  line(P.ink, shoulder - 4.8, shV - 8.4, shoulder + 6.8, shV - 9.0, 0.65)
  line(P.brass, shoulder - 4.5, shV - 7.6, shoulder + 6.5, shV - 8.2, 0.55)

  // Curved inquisitor double belt & holstered blunderbuss when 2H!
  splineRibbon(fig, [
    [hip - 7.6, hipV + 2.4, 1.7, 1.7],
    [hip, hipV + 1.5, 1.8, 1.8],
    [hip + 7.2, hipV + 0.9, 1.6, 1.6]
  ], P.leather, 3)
  line(P.brass, hip - 6.8, hipV + 3.0, hip + 6.6, hipV + 1.6, 0.52)
  stud(P.brass, hip + 2.0, hipV + 1.5, 2.2, 1.9)
  stud(P.ink, hip + 2.0, hipV + 1.5, 1.0, 0.85)
  if (twoHand) {
    line(P.ink, hip - 7, hipV + 1, hip - 15, hipV - 6, 2.4, 1.9)
    line(P.leather, hip - 7, hipV + 1, hip - 11, hipV - 2.5, 1.5, 1.2)
    line(P.iron, hip - 10.5, hipV - 2, hip - 14.5, hipV - 5.5, 1.4, 1.7)
    line(P.brass, hip - 14, hipV - 5, hip - 16, hipV - 7, 1.9, 2.5)
  }

  // 5. WEIGHTED SPLIT IVORY STOLE (curved draping ecclesiastical cloth with folds — ZERO stiff rectangles!).
  const sW1 = wind * 1.45 + (walk ? -5.0 : 0)
  const sW2 = wind2 * 1.15 + (walk ? -2.2 : 0)
  const rTopX = shoulder + 4.4, rBotX = hip + 6.6 + sW2 * 0.6
  const lTopX = shoulder - 3.0, lBotX = hip - 3.8 + sW1 * 0.88
  // Curved right stole panel (tapers lightly through belt, flares organically toward weighted hem!).
  const rMidX = (rTopX + rBotX) * 0.5 + 0.8, rMidY = (shV + 14) * 0.5
  splineRibbon(fig, [
    [rTopX, shV + 1.2, 2.3, 2.1],
    [rMidX, rMidY + 3, 2.0, 1.9],
    [rMidX + 0.6, rMidY - 5, 2.2, 2.1],
    [rBotX, 13.5, 2.7, 2.5]
  ], P.stole, 4)
  splineRibbon(fig, [
    [rTopX - 1.1, shV + 1.0, 1.0, 0.8],
    [rMidX - 1.0, rMidY, 0.9, 0.8],
    [rBotX - 1.2, 13.8, 1.1, 0.9]
  ], P.stoleShade, 3)
  line(P.lining, rBotX - 2.0, 14.5, rBotX + 2.4, 13.2, 1.25)

  // Curved left stole panel (gracefully S-curved weighted cloth sweeping with stride!).
  const lMidX = (lTopX + lBotX) * 0.5 - 0.6, lMidY = (shV + 12) * 0.5
  splineRibbon(fig, [
    [lTopX, shV + 1.4, 2.4, 2.2],
    [lMidX, lMidY + 3, 2.1, 2.0],
    [lMidX - 0.7, lMidY - 5, 2.4, 2.2],
    [lBotX, 11.2, 3.0, 2.8]
  ], P.stole, 4)
  splineRibbon(fig, [
    [lTopX - 1.2, shV + 1.2, 1.0, 0.8],
    [lMidX - 1.3, lMidY, 1.1, 0.9],
    [lBotX - 1.6, 11.8, 1.2, 1.0]
  ], P.stoleShade, 3)
  line(P.lining, lBotX - 2.6, 12.2, lBotX + 2.4, 11.0, 1.3)

  // Weighted upper shoulder mantle + high dark wine-lined gorget collar!
  const x = shoulder, y = shV
  clothDrape(fig,
    [[x - 10, y + 7], [x - 2, y + 4.5], [x + 5, y + 2]],
    [[x - 23 - drift * 0.35, y - 8 + wind * 1.1], [x - 15, y - 9.5 + wind * 0.7], [x - 5, y - 5], [x + 5, y - 4]],
    { base: P.cassock, dark: P.cassockFar, lit: P.cassockHi }, 2, 1.4
  )
  splineRibbon(fig, [
    [x - 6.8, y + 3.6, 2.2, 2.4],
    [x + 0.5, y + 2.8, 2.5, 2.8],
    [x + 7.2, y + 3.0, 2.0, 2.2]
  ], P.iron, 3)
  splineRibbon(fig, [
    [x - 5.8, y + 4.4, 1.4, 1.3],
    [x + 0.5, y + 3.8, 1.5, 1.4],
    [x + 6.4, y + 4.0, 1.3, 1.2]
  ], P.lining, 3)

  // Curved streaming ivory blindfold tails whipping smoothly BACKWARD behind the nape!
  const tailFlut = wind * 1.15 + (walk ? -2.4 : 0)
  splineRibbon(fig, [
    [neck - 4, y + 9.5, 1.6, 1.5],
    [neck - 13, y + 10.6 + tailFlut * 0.4, 1.5, 1.4],
    [neck - 24, y + 8.5 + tailFlut, 0.9, 0.8]
  ], P.stole, 4)
  splineRibbon(fig, [
    [neck - 5, y + 8.0, 1.2, 1.1],
    [neck - 13, y + 6.2 + tailFlut * 0.6, 1.1, 1.0],
    [neck - 20, y + 3.2 + tailFlut * 1.1, 0.6, 0.5]
  ], P.stoleShade, 4)

  // 6. NEAR AXE ARM (curved anatomical sleeve, vambrace & layered 3-lame cathedral pauldron!).
  fig.limb(shNearU, shNearV, handU, handV, 12.8, 12.2, -1, 2.8, 2.2, 1.7, P.sleeve)
  const { ju: elU, jv: elV, eu: gripU, ev: gripV } = fig.joint
  limbSegment(fig, shNearU, shNearV, elU, elV, PROF_DUEL_UARM, P.sleeve, P.cassockHi)
  limbSegment(fig, elU, elV, gripU, gripV, PROF_DUEL_FARM, P.leather, P.iron)
  const du = gripU - elU, dv = gripV - elV
  // Linen wrist bandage cuff + shaped gauntlet back.
  line(P.stole, elU + du * 0.76, elV + dv * 0.76, gripU, gripV, 2.2, 1.9)
  stud(P.boot, gripU, gripV, 2.2, 2.3)

  // Sculpted 3-lame cathedral pauldron hugging the deltoid contour cleanly (no cluttered glint soup!).
  const px = shNearU - 1.2, py = shNearV + 0.8 + clamp((gripV - shV + 12) * 0.12, -1.5, 2.8)
  for (let i = 2; i >= 0; i--) {
    const v = py - i * 2.85
    splineRibbon(fig, [
      [px - 5.4, v - 1.0, 1.9, 1.6],
      [px - 0.5, v + 1.2, 2.3, 2.1],
      [px + 4.8, v - 0.8, 1.8, 1.7]
    ], i === 0 ? P.plate : P.iron, 3)
    line(i === 0 ? P.brass : P.ink, px - 4.4, v - 2.0, px + 3.8, v - 2.4, 0.58)
  }
  stud(P.brass, px + 2.4, py - 0.2, 1.55)

  // 7. POST-CLASSIFY HAND-SCULPTED FOCAL PASS ON fig.G.tone:
  //    - Row-sculpted Blindfolded Head, Weathered Planes & Layered Beard Locks (MASK_VALEN_HEAD)
  //    - Crisp Broken Sun Medallion centered between split ivory stole (MASK_SUN_MEDALLION)
  //    - Clean spaced gold thorn embroidery stitches & subtle reflected cloth bounce rims!
  const medU = shoulder + 1.6, medV = shV - 6.8
  finishSculpt(fig, () => {
    const kGold = fig.info.key0[P.gold]
    const kBrass = fig.info.key0[P.brass] + 2
    const kIvory = fig.info.key0[P.ivory]
    const kCoatBounce = fig.info.key0[P.cassock] + 3
    // Clean, deliberate spaced gold thorn marks along the two weighted ivory stole panels (never merged noise!).
    for (let i = 0; i < 3; i++) {
      const q = 0.26 + i * 0.24
      const lx = lTopX + (lBotX - lTopX) * q - 0.3, ly = shV - (shV - 12.5) * q
      paintRun(fig, lx - 1.2, ly + 1.0, lx + 1.0, ly - 0.8, kBrass)
      paintCluster(fig, lx, ly, kGold, 2, 1)
      const rx2 = rTopX + (rBotX - rTopX) * q + 0.2, ry2 = shV - (shV - 14.5) * q
      paintRun(fig, rx2 - 0.9, ry2 + 0.9, rx2 + 1.0, ry2 - 0.8, kBrass)
      paintCluster(fig, rx2, ry2, kGold, 2, 1)
    }
    // Crisp stepped ivory edge highlights along the stole folds.
    paintRun(fig, lTopX + 1.3, shV - 2, lBotX + 1.4, 14, kIvory)
    paintRun(fig, rTopX + 1.4, shV - 2, rBotX + 1.4, 16, kIvory)
    // Broken Sun Medallion suspended cleanly in the dark sternum cleft!
    paintRun(fig, shoulder - 1.2, shV + 1.5, medU - 1.5, medV + 3.5, kBrass)
    paintRun(fig, shoulder + 4.8, shV + 1.2, medU + 1.8, medV + 3.5, kBrass)
    paintMask(fig, MASK_SUN_MEDALLION, tmap, medU, medV, 0, 1, false)
    // Hand-sculpted sharp 3/4 profile blindfolded face, hooked nose, layered beard & canted hat!
    paintMask(fig, MASK_VALEN_HEAD, tmap, neck + 0.5, y + 3.2, headPitch, 1, true)
    // Subtle reflected bounce rim on the shadow-side back cassock folds.
    addBounceRim(fig, [P.cassock, P.cassockFar], kCoatBounce, 3)
  })

  fig.at(offU, offV, PT2); offX = PT2[0]; offY = PT2[1]
  fig.at(gripU, gripV, PT); gripX = PT[0]; gripY = PT[1]
  cache.a0 = offX; cache.a1 = offY; cache.a2 = gripX; cache.a3 = gripY
  sigStore(cache.sig, 21)
  cache.valid = true
  }

  const rx = round(e.x), ry = round(e.y)
  const smode = stampMode(e.flash > 0, false)
  drawFig(r, fig, alt, rx, ry, 0.38, e.flash > 0, false)

  const b = r.batch
  if (!twoHand) {
    const gunAng = bp ? bp.gunAng : (shoot ? 0.05 + 0.22 * cut : kneel ? -1.1 : -0.58)
    stampRot(b, WP_BLUNDERBUSS, rx + offX, ry + offY, gunAng, e.d, 0.377, smode)
    stamp(b, GRIP, rx + offX, ry + offY, e.d, 0.376, smode)
  }
  stampRot(b, e.ext ? WP_VALEN_AXE_2H : WP_VALEN_AXE_1H, rx + gripX, ry + gripY, wAng, e.d, 0.375, smode)
  if (twoHand) {
    stamp(b, GRIP, rx + offX, ry + offY, e.d, 0.373, smode)
  }
  stamp(b, GRIP, rx + gripX, ry + gripY, e.d, 0.372, smode)
}

// The Executioner carries a ruined shrine on his shoulders. A separate
// The Executioner carries a ruined cathedral bell-frame on hunched scarred shoulders.
// Organic curved giant musculature, weighted folded executioner's skirt, riveted iron head-cage.
const gaoler=buildEnemy([192,154],[96,138],R_LEATHER,R_WINE)
const PROF_TROLL_THIGH = [[0, 7.6, 6.8, 0], [0.4, 7.2, 6.4, 0.8], [1, 5.4, 4.8, 0]]
const PROF_TROLL_SHIN  = [[0, 5.5, 5.0, 0], [0.35, 5.2, 5.8, -0.8], [1, 4.4, 4.0, 0]]
const PROF_TROLL_UARM  = [[0, 10.6, 9.2, 0], [0.38, 10.2, 8.8, 1.4], [1, 6.8, 6.0, 0]]
const PROF_TROLL_FARM  = [[0, 6.8, 6.0, 0], [0.32, 7.4, 6.4, -1.0], [1, 5.2, 4.6, 0]]

function drawTroll(r,e,t,lightDir){
  const {fig,P,tmap,line,dot,rivet,chain}=gaoler
  const p=e.pose
  const {x,y,waist,hip,stride,angle:ang,hand:hu,height:hv}=p
  const swing=sin(p.time*.091)*1.3+stride*3-p.drag
  const deadCinder=e.act==='dead'&&e.age>24
  const ent=e._ent||e
  const rx=round(e.x),ry=round(e.y),mode=stampMode(e.flash>0,false)
  let cache=ent._dlCache
  if(!deadCinder){
    TMP_SIG[0]=lightDir?round(lightDir[0]*20):-12
    TMP_SIG[1]=lightDir?round(lightDir[1]*20):-16
    TMP_SIG[2]=e.d
    TMP_SIG[3]=round(x*2);TMP_SIG[4]=round(y*2);TMP_SIG[5]=round(waist*2);TMP_SIG[6]=round(hip*2)
    TMP_SIG[7]=round(p.arm*2);TMP_SIG[8]=round(hu*2);TMP_SIG[9]=round(hv*2)
    TMP_SIG[10]=round(p.front*2);TMP_SIG[11]=round(p.back*2);TMP_SIG[12]=round(p.lift*2);TMP_SIG[13]=round(p.heel*2)
    TMP_SIG[14]=round((x+21+5*p.twist)*2);TMP_SIG[15]=round((y-23-9*p.twist+stride*3)*2)
    TMP_SIG[16]=round(swing*2);TMP_SIG[17]=round(p.pitch*32)
    if(cache&&cache.valid&&sigMatches(cache.sig,18)){
      drawList(r,cache,fig.colors,gaoler.alt,rx,ry,.38,e.flash>0,false)
      if(e.act==='dead'&&e.age>30)return
      stampRot(r.batch,WP_CATHEDRAL_SLAB,rx+cache.gripX,ry+cache.gripY,ang,e.d,.375,mode)
      stamp(r.batch,GRIP_LARGE,rx+cache.gripX,ry+cache.gripY,e.d,.374,mode)
      return
    }
  }else if(cache){
    cache.valid=false
  }
  applyLight(fig,lightDir)
  fig.begin({turn:e.d})

  // Heavy anatomical giant legs, iron knee caps & iron-shod boots!
  for(const s of [-1,1]){
    const u=s>0?p.front:p.back,v=s>0?p.lift:p.heel
    const near=s>0
    fig.limb(hip+5*s,waist,u,v+5,16,15,1,5.2,4.0,3.2,near?P.hide:P.dark)
    const {ju:a,jv:b,eu:c,ev:d}=fig.joint
    limbSegment(fig,hip+5*s,waist,a,b,PROF_TROLL_THIGH,near?P.hide:P.dark,near?P.hideLit:0)
    limbSegment(fig,a,b,c,d,PROF_TROLL_SHIN,near?P.boot:P.far)
    splineRibbon(fig,[[c-4.5,d+1,2.5,4.8],[c+1.5,d-.8,2.8,4.0],[c+9.5,d-3.2,1.6,1.8]],near?P.boot:P.far,3)
    line(P.ink,c-4,d-5,c+9,d-5,.7)
    line(P.mail,c+3,d-.8,c+8,d-2.5,2.2,1.3)
    line(P.gold,c-4,d+1,c+3,d+1,.85)
    if(near){
      dot(P.mail,a,b,5.2,5.3)
      line(P.silver,a-3,b+3,a+3,b+4,.85)
      rivet(a+1,b,2.0)
    }
  }

  // Far giant fist & weighted tattered penitent back cloak!
  const hand=x+21+5*p.twist, knuckle=y-23-9*p.twist+stride*3
  fig.limb(x+8,y-3,hand,knuckle,17,16,-1,5.6,4.2,3.6,P.hide)
  limbSegment(fig,x+8,y-3,fig.joint.ju,fig.joint.jv,PROF_TROLL_UARM,P.hide)
  limbSegment(fig,fig.joint.ju,fig.joint.jv,fig.joint.eu,fig.joint.ev,PROF_TROLL_FARM,P.hide,P.muscle)
  dot(P.muscle,fig.joint.eu,fig.joint.ev,5.2,5.0)
  line(P.mail,fig.joint.eu-6,fig.joint.ev+5,fig.joint.eu+3,fig.joint.ev+7,2.4)
  for(let i=0;i<3;i++)line(P.ash,fig.joint.eu+i*2,fig.joint.ev+1,fig.joint.eu+i*2-1,fig.joint.ev-4+i,.7)

  // Weighted tattered dark sackcloth cloak cascading down the executioner's hunched back!
  clothDrape(fig,
    [[x-17,y+11],[x-2,y+8],[x+11,y+3]],
    [[x-26,y-18],[hip-17,waist-11],[hip-11,10],[hip+5,waist-2]],
    {base:P.coat,dark:P.dark,lit:P.folds},3,2.5
  )

  // Bespoke swept organic bruised cadaverous giant torso (weathered hide + deep shadows + restrained pectoral crests + bondage chains!).
  curvedMuscle(fig,[
    [hip+2,waist+4,15.5,14.5],
    [(hip+x)*.5+1,(waist+y)*.5+2,18.5,17.2],
    [x-2,y+2,20.5,18.8]
  ],P.hide,P.hideLit,P.furFar,4)
  // Sculpted pectoral & bruised rib planes (restrained weathered skin highlights, NOT flat bright peach!).
  splineRibbon(fig,[[x+1,y+4,6.5,5.8],[x+11,y+1,5.2,4.6]],P.muscle,3)
  splineRibbon(fig,[[x-6,y-5,5.5,4.8],[hip+5,waist+9,5.0,4.2]],P.far,3)
  for(let i=0;i<3;i++)line(P.blood,x+3+i*2.8,y-2-i*1.5,x+7+i*2.4,y-7-i*1.5,.7,.35)
  // Crisscrossing iron penitent chains biting into the executioner's chest!
  chain(x-13,y+7,hip+9,waist+3,2,9)
  chain(x+11,y+5,hip-10,waist+4,2,8)
  // Heavy weighted leather & bloodied crimson executioner's skirt with sculpted folds!
  clothDrape(fig,
    [[x-12,y-3],[hip,waist+2],[x+15,y-4]],
    [[hip-13,12],[hip-4,8],[hip+5,9],[hip+14,11]],
    {base:P.strap,dark:P.far,lit:P.coat},3,2.2
  )
  clothDrape(fig,
    [[hip-7,waist+4],[hip+9,waist]],
    [[hip-6,13],[hip+2,11],[hip+9,12]],
    {base:P.blood,dark:P.ink},2,1.6
  )
  // Heavy riveted iron & leather executioner belt + hanging votive chain!
  splineRibbon(fig,[[hip-14,waist+4,3.0,3.0],[hip,waist+2.5,3.2,3.2],[hip+12,waist+1,2.8,2.8]],P.mail,3)
  for(let i=0;i<4;i++)rivet(hip-11+i*6,waist+4-i*.8,1.5)
  chain(hip-13,waist+3,hip+6,waist,7,10)
  line(P.gold,hip-2,waist-6,hip-3+swing*.35,waist-17,1)

  // Curved forged iron bell-frame shoulder yoke with weathered crooked cathedral finials!
  for(let i=0;i<3;i++){
    const a=x-20+i*8,b=y+10+i*3
    splineRibbon(fig,[[a+5,b-4,3.4,3.2],[a+1,b+8,2.4,2.2],[a-2,b+16,0.7,0.6]],P.mail,3)
    line(P.gold,a-2,b+6,a+5,b+5,.8)
  }
  splineRibbon(fig,[[x-20,y+11,4.2,4.0],[x-3,y+14,4.5,4.2],[x+13,y+17,3.8,3.6]],P.mail,3)
  line(P.gold,x-20,y+14,x+11,y+20,.9)
  for(let i=0;i<4;i++)rivet(x-17+i*7,y+11+i*1.3,1.6)
  chain(x-19,y+9,x-27+swing,y-14,3,11)
  line(P.strap,x+1,y+12,hip-11,waist+5,2.4)

  // Massive organic curved near arm with scars, bell pauldron, gilt cross & iron manacles!
  fig.limb(p.arm,y+2,hu,hv,20,19,-1,6.5,5.0,4.0,P.hide)
  const {ju:j,jv:k,eu:u,ev:v}=fig.joint
  limbSegment(fig,p.arm,y+2,j,k,PROF_TROLL_UARM,P.hide,P.hideLit,P.furFar)
  limbSegment(fig,j,k,u,v,PROF_TROLL_FARM,P.hide,P.muscle,P.far)
  for(let i=0;i<3;i++)line(P.blood,x-14+i*3,y+5-i,x-11+i*3,y+.5-i,.78,.36)
  line(P.strap,x-18,y-4,x-6,y-6,2.1)
  rivet(x-11,y-5,1.8)
  // Curved bell-shaped cathedral pauldron with raised gilt cross & crisp upper shadow crease!
  const cap=p.arm-1, top=y+10+clamp((hv-y+22)*.11,-1,4)
  line(P.ink,cap-12,top+1,cap+8,top+1,1.8)
  splineRibbon(fig,[
    [cap-11,top-8,4.6,3.8],
    [cap-2,top-1,6.2,5.6],
    [cap+8,top-6,4.2,3.6]
  ],P.mail,3)
  line(P.silver,cap-7,top,cap+3,top+1.5,1.0)
  line(P.gold,cap-11,top-9,cap+6,top-8,1.15)
  line(P.ink,cap-2,top,cap-2,top-10,1.7)
  line(P.ink,cap-6,top-4,cap+3,top-4,1.5)
  line(P.thread,cap-2,top,cap-2,top-10,.78)
  line(P.thread,cap-5,top-4,cap+2,top-4,.75)
  rivet(cap+6,top-6,1.5)
  chain(cap-10,top-9,cap+6,top-8,5,10)
  const dx=u-j,dy=v-k
  for(const q of [.46,.74]){
    const cx=j+dx*q,cy=k+dy*q
    line(P.ink,cx-dy*.3,cy+dx*.3,cx+dy*.3,cy-dx*.3,2.45)
    line(P.mail,cx-dy*.3,cy+dx*.3,cx+dy*.3,cy-dx*.3,1.75)
    rivet(cx,cy,1.45)
  }
  chain(j-3,k,j-3+swing,max(2,k-11),1,5)
  dot(P.muscle,u,v,4.9,4.9)

  // Post-classify row-sculpted riveted iron penitent head-cage + reflected bounce rims!
  const pitch=round(p.pitch*32)/32
  finishSculpt(fig,()=>{
    paintMask(fig,MASK_TROLL_HEAD,tmap,x+12,y+3,pitch,1,true)
    addBounceRim(fig,[P.coat,P.strap,P.hide],fig.info.key0[P.hide]+3,3)
  })

  fig.at(u,v,PT)
  if(!deadCinder){
    if(!cache)cache=ent._dlCache=makeDLCache(max(1024,fig.G.list.n))
    copyListInto(fig.G.list,cache)
    cache.gripX=PT[0];cache.gripY=PT[1]
    sigStore(cache.sig,18)
    cache.valid=true
  }
  drawEnemy(r,e,gaoler,rx,ry,.38)
  if(e.act==='dead'&&e.age>30)return
  stampRot(r.batch,WP_CATHEDRAL_SLAB,rx+PT[0],ry+PT[1],ang,e.d,.375,mode)
  stamp(r.batch,GRIP_LARGE,rx+PT[0],ry+PT[1],e.d,.374,mode)
}

// Scourge hound — sculpted gaunt predatory canine anatomy!
// Curved arched spine & taut belly, contoured digitigrade legs with clawed paws, wrapped curved
// exposed ribs, curved dorsal hackle clumps, iron collar + chain, row-sculpted skull + hinged jaw!
const hound=buildEnemy([132,92],[66,76],R_FUR,R_HIDE)
const PROF_DOG_HAUNCH = [[0, 5.2, 4.4, 0], [0.45, 4.4, 3.6, 0.8], [1, 2.8, 2.4, 0]]
const PROF_DOG_SHIN   = [[0, 2.7, 2.4, 0], [0.4, 2.4, 2.6, -0.5], [1, 1.7, 1.5, 0]]

function drawDog(r,e,t,lightDir){
  const {fig,P,tmap,line,dot,rivet,chain}=hound
  const pose=e.pose
  const {stretch,dip,neck,air,spring,wilt,bite,tail}=pose
  const y=18-dip
  const hip=-13-stretch*3,shoulder=8+stretch*3
  const rump=y+sin(pose.time*.09+e.home)*.8+2.4*stretch+3*wilt
  const deadCinder=e.act==='dead'&&e.age>24
  const ent=e._ent||e
  const rx=round(e.x),ry=round(e.y-e.offset)
  let cache=ent._dlCache
  if(!deadCinder){
    TMP_SIG[0]=lightDir?round(lightDir[0]*20):-12
    TMP_SIG[1]=lightDir?round(lightDir[1]*20):-16
    TMP_SIG[2]=e.d
    TMP_SIG[3]=round(stretch*10);TMP_SIG[4]=round(dip*2);TMP_SIG[5]=round(neck*2)
    TMP_SIG[6]=round(air*16);TMP_SIG[7]=round(spring*16);TMP_SIG[8]=round(wilt*16);TMP_SIG[9]=round(bite*16)
    TMP_SIG[10]=round(tail*2);TMP_SIG[11]=round(pose.drag*2);TMP_SIG[12]=round(rump*2)
    TMP_SIG[13]=round(pose.head*24);TMP_SIG[14]=round(pose.jaw*4)
    TMP_SIG[15]=round(pose.x0*2);TMP_SIG[16]=round(pose.y0*2)
    TMP_SIG[17]=round(pose.x1*2);TMP_SIG[18]=round(pose.y1*2)
    TMP_SIG[19]=round(pose.x2*2);TMP_SIG[20]=round(pose.y2*2)
    TMP_SIG[21]=round(pose.x3*2);TMP_SIG[22]=round(pose.y3*2)
    TMP_SIG[23]=round(sin(pose.time*.15)*2)
    if(cache&&cache.valid&&sigMatches(cache.sig,24)){
      drawList(r,cache,fig.colors,hound.alt,rx,ry,.376,e.flash>0,false)
      return
    }
  }else if(cache){
    cache.valid=false
  }
  applyLight(fig,lightDir)
  fig.begin({turn:e.d})

  // Curved ragged wolf-hound tail!
  curvedMuscle(fig,[
    [hip,rump+3,2.8,2.4],
    [hip-10,rump+9+tail,2.4,1.9],
    [hip-19,rump+6+tail-pose.drag,0.75,0.6]
  ],P.fur,P.hide,P.furFar,3)
  furLock(fig,hip-8,rump+7+tail*.4,2.45,10,2.8,-0.3,P.fur,P.ash,P.furFar)

  // Anatomical contoured digitigrade legs (far darkened clearly behind near)!
  for(const s of [-1,1]){
    const near=s>0
    const p=near?P.hide:P.dark
    const i=near?0:1
    const rear=hip-2+pose['x'+i]-spring*11-wilt*5
    const h=pose['y'+i]+air*8+1.5
    const knee=hip+4+s*2+pose['x'+i]*.4-4*spring
    limbSegment(fig,hip,rump,knee,rump-6,PROF_DOG_HAUNCH,p,near?P.hideLit:0)
    limbSegment(fig,knee,rump-6,rear-3,h+5,PROF_DOG_SHIN,p)
    splineRibbon(fig,[[rear-3,h+5,1.6,1.4],[rear,h,1.3,1.2]],p,2)
    const paw=shoulder+4+pose['x'+(i+2)]+spring*11+bite*4+wilt*5
    const v=pose['y'+(i+2)]+1.5+air*8
    fig.limb(shoulder+s*2,y+1,paw,v,12.4,12.3,-1,2.6,1.8,1.2,p)
    limbSegment(fig,shoulder+s*2,y+1,fig.joint.ju,fig.joint.jv,[[0,3.5,3.0,0],[.5,2.9,2.5,.3],[1,2.1,1.8,0]],p,near?P.hideLit:0)
    limbSegment(fig,fig.joint.ju,fig.joint.jv,fig.joint.eu,fig.joint.ev,[[0,2.2,1.9,0],[.5,1.8,1.6,-.2],[1,1.3,1.2,0]],p)
    for(const [u,b] of [[rear,h],[fig.joint.eu,fig.joint.ev]]){
      dot(p,u+1,b,2.8,1.6)
      curvedMuscle(fig,[[u+2,b+.3,0.85,0.7],[u+4.8,b-1.1,0.35,0.3]],near?P.ivory:P.ash,0,0,2)
    }
  }

  // Curved arched predator torso & taut tucked flank!
  curvedMuscle(fig,[
    [hip-1,rump+2,6.5,5.8],
    [(hip+shoulder)*.5,y+3,5.8,4.6],
    [shoulder+1,y+2,8.4,7.6]
  ],P.hide,P.hideLit,P.furFar,4)
  // Deep crimson flank tear behind the wrapped curved ribs.
  splineRibbon(fig,[[hip+5,rump+1,3.2,3.0],[shoulder-2,y,4.0,3.6]],P.blood,3)
  // Sleek swept-back mangy wolf-hound dorsal hackle clumps hugging the arched spine (NO upright fence spikes!).
  for(let i=0;i<4;i++){
    const q=i/3
    const u=hip+4+(shoulder-hip-3)*q,v=rump+(y-rump)*q+4.2+i*.5+.4*sin(pose.time*.15-i*.65)
    furLock(fig,u,v,PI*(0.96+q*.08),10+i*.9,4.2,0.22,P.fur,P.hide,P.furFar)
  }
  const skullX=shoulder+8+5*bite,skullY=y+4+neck
  curvedMuscle(fig,[[shoulder,y+4,7.4,6.4],[skullX-2,skullY-1,5.2,4.4]],P.fur,P.hide,P.furFar,3)
  // 4 anatomically curved exposed ivory ribs wrapping the flank!
  for(let i=0;i<4;i++){
    const a=hip+6+i*(shoulder-hip)*.16,b=y+4.5+(rump-y)*.43-i*.08
    splineRibbon(fig,[[a+.5,b+1,1.0,0.9],[a-1.0,b-2.5,0.95,0.8],[a+.6,b-6.2-i*.5,0.55,0.45]],P.ivory,2)
    line(P.ink,a+1.0,b+.5,a-.4,b-4.8,.62)
  }
  // Riveted iron collar & swaying broken chain!
  const pitch=pose.head
  const colU=skullX-6,colV=skullY
  line(P.dark,colU+1,colV+6,colU-2,colV-6,3.0)
  line(P.mail,colU+1,colV+6,colU-2,colV-6,2.0)
  for(let i=0;i<3;i++)rivet(colU-i*.8,colV+4-i*3.8,1.05)
  chain(colU-2,colV-6,colU-4-pose.drag,colV-12+air*3,1,4)

  // Post-classify row-sculpted gaunt canine skull + hinged mobile snarling jaw!
  const jawAng=-(0.08+pose.jaw*0.055)
  finishSculpt(fig,()=>{
    paintMask(fig,MASK_HOUND_JAW,tmap,skullX,skullY-2,pitch+jawAng,1,true)
    paintMask(fig,MASK_HOUND_HEAD,tmap,skullX-1,skullY+1.5,pitch,1,true)
    addBounceRim(fig,[P.hide,P.fur],fig.info.key0[P.hide]+3,3)
  })
  if(!deadCinder){
    if(!cache)cache=ent._dlCache=makeDLCache(max(512,fig.G.list.n))
    copyListInto(fig.G.list,cache)
    sigStore(cache.sig,24)
    cache.valid=true
  }
  drawEnemy(r,e,hound,rx,ry,.376)
}

// 5. BOSS 1 — THE ANTLERED CLERIC ABOMINATION (Monumental Organic Reliquary Beast, ~184px!)
// Prominent row-sculpted elk cranium + separately hinged mobile jaw, thick-burred S-curved organic
// branching elk antlers wrapped in gold wire, anatomical wrapped ribcage & musculature, weighted
// folded tattered drapery, organic curved immense claw-arm & hooked talons, uncluttered Phase II rupture.
// =================================================================================================
const CLERIC_FIG = (() => {
  const fig = createFigure({
    size: [300, 244], root: [150, 224], march: 38, maxRects: 8800, outline: INK, selout: true, light: [-0.58, -0.82],
    parts: {
      shadow:    { ramp: R_COAT, dim: 1, seam: false },
      mantle:    { ramp: R_COAT, base: 2, seam: false },
      mantleLit: { ramp: R_COAT, base: 3, seam: false },
      vestment:  { ramp: R_WINE, base: 2, seam: false },
      vestLit:   { ramp: R_WINE, base: 3, seam: false },
      furBack:   { ramp: R_FUR, dim: 1, seam: false },
      fur:       { ramp: R_FUR, base: 2, seam: false },
      legFar:    { ramp: R_HIDE, dim: 2, seam: false },
      hide:      { ramp: R_HIDE, base: 2, seam: false },
      hideLit:   { ramp: R_HIDE, base: 3, seam: false },
      sinew:     { ramp: R_WINE, dim: 1, seam: false },
      flesh:     { ramp: R_SKIN, base: 2, seam: false },
      iron:      { ramp: R_STEEL, base: 2, finish: 'metal', seam: false },
      steel:     { ramp: R_STEEL, base: 4, finish: 'metal', seam: false },
      brass:     { ramp: R_BRASS, base: 3, finish: 'gloss', seam: false },
      gold:      { ramp: [R_BRASS[4]], flat: true },
      goldHi:    { ramp: [R_BRASS[5]], flat: true },
      boneFar:   { ramp: R_BONE, dim: 1, seam: false },
      bone:      { ramp: R_BONE, base: 3, seam: false },
      boneLit:   { ramp: R_BONE, base: 4, finish: 'gloss', seam: false },
      ash:       { ramp: [R_BONE[3]], flat: true },
      ivory:     { ramp: [R_BONE[5]], flat: true },
      ink:       { ramp: [INK], flat: true },
      coreDark:  { ramp: [0x661325], flat: true },
      ember:     { ramp: [0xd8692a], flat: true },
      molten:    { ramp: [0xffb446], flat: true },
      whiteHot:  { ramp: [0xffedd2], flat: true },
    }
  })
  const P = fig.part
  const tmap = buildToneMap(fig, {
    coat: P.mantle, wine: P.vestment, fur: P.fur, hide: P.hide,
    skin: P.flesh, steel: P.iron, brass: P.brass, bone: P.bone,
    ember: P.ember, hot: P.whiteHot, eye: P.molten
  })
  return { fig, alt: makeAltPalettes(fig), tmap, cache: makeSingletonCache() }
})()

const PT_EYE = new Float64Array(2)
const PROF_CLERIC_THIGH = [[0, 11.2, 9.6, 0], [0.35, 10.6, 8.8, 1.5], [0.75, 7.6, 6.2, 0.8], [1, 6.4, 5.4, 0]]
const PROF_CLERIC_SHIN  = [[0, 6.5, 5.8, 0], [0.35, 6.2, 7.0, -1.6], [0.78, 4.4, 3.8, -0.8], [1, 4.0, 3.5, 0]]
const PROF_CLERIC_META  = [[0, 4.1, 3.8, 0], [0.5, 3.4, 3.1, -0.5], [1, 3.6, 3.3, 0]]
const PROF_CLERIC_UARM  = [[0, 16.5, 14.2, 0], [0.32, 15.2, 12.6, 2.2], [0.72, 12.0, 10.4, 1.0], [1, 11.2, 9.8, 0]]
const PROF_CLERIC_FARM  = [[0, 12.4, 10.8, 0], [0.28, 13.6, 11.4, -1.8], [0.68, 10.2, 8.8, -0.9], [1, 8.2, 7.2, 0]]
const PROF_CLERIC_BRKU  = [[0, 10.8, 9.5, 0], [0.45, 9.6, 8.4, 1.2], [1, 7.4, 6.6, 0]]
const PROF_CLERIC_BRKF  = [[0, 8.2, 7.2, 0], [0.35, 8.4, 7.4, -1.0], [1, 5.6, 4.8, 0]]

function drawCleric(r, e, t, lightDir) {
  const { fig, alt, tmap, cache } = CLERIC_FIG
  const P = fig.part
  const bp = e.pose
  const ct = bp ? bp.time : t
  const f = e.age || 0, m = e.act || 'idle', a = e.attack, step = e.stride || 0
  const walk = abs(e.vx || 0) > 0.2
  const kneel = m === 'kneel', swing = m === 'swing', roar = m === 'change', hurt = m === 'hurt'
  const prep = swing ? clamp(f / max(1, a.wind - 3)) ** 1.15 : 0
  const cut = swing ? clamp((f - a.wind + 3) / 6) : 0
  const howl = bp ? bp.howl : (roar ? sin(f * PI / 78) : 0)
  const lift = walk ? sin(step) : 0
  const flex = prep - cut
  const sway = sin(ct * 0.068)
  const wind = sin(ct * 0.092) * 2.2 + clamp((e.gust || 0) * 0.16, -3, 3)

  const phase2 = e.phase === 2
  const rupture = bp ? bp.rupture : (phase2 ? (roar ? clamp((f - 8) / 24) : 1) : 0)
  const pulse = 0.5 + 0.5 * sin(ct * (phase2 ? 0.17 : 0.085))

  const rumpU = bp ? bp.rumpU : (-19 - rupture * 2)
  const rumpV = bp ? bp.rumpV : (50 - (kneel ? 22 : 0) + abs(lift) * 3.5)
  const chestU = bp ? bp.chestU : (14 + cut * 16 - 10 * flex + sway * 1.5 + rupture * 2.5 - (hurt ? 4 : 0))
  const chestV = bp ? bp.chestV : (88 + sway * 2.0 + abs(lift) * 3.5 + flex * 12 + howl * 18 - cut * 14 - (kneel ? 36 : 0) + rupture * 2.5)
  const headU = bp ? bp.headU : (chestU + 21 + cut * 6 - howl * 3 + rupture * 3)
  const headV = bp ? bp.headV : (chestV + 13 + howl * 19 + flex * 8 - (kneel ? 10 : 0) + rupture * 3.5)
  const big = !e.broken, slamming = swing && (a.kind === 'slam' || a.kind === 'tremor'), curl = (slamming ? 1.08 : 1) * flex
  let wu = bp ? bp.clawU : (20 + cut * 44 + flex * 16)
  let wv = bp ? bp.clawV : ((big ? 16 : 12) + curl * (slamming ? 96 : 68) + cut * (slamming ? -2 : 18))
  if (!bp && kneel) { wu = 34; wv = 10 }
  const farHandU = bp ? (chestU + bp.farU) : (chestU + 28 + cut * 10)
  const farHandV = bp ? bp.farV : (kneel ? 12 : 24 + flex * 54 + cut * 4)
  const headPitch = round((bp ? -bp.headPitch : (howl * 0.36 - cut * 0.22 + prep * 0.12 + sway * 0.035 - (kneel ? 0.25 : 0))) * 32) / 32
  const jawAng = -(bp ? bp.jawOpen : (0.08 + howl * 0.42 + prep * 0.18 + cut * 0.22 + rupture * 0.14))
  const fBackU = bp ? bp.backX : (-lift * 15 - 13.5)
  const fFrontU = bp ? bp.frontX : (lift * 15 + 5.5)
  const fBackV = bp ? bp.backY : ((walk ? max(0, -cos(step) * 8) : 0) + 5)
  const fFrontV = bp ? bp.frontY : ((walk ? max(0, cos(step) * 8) : 0) + 5)
  const mTailY = 17 + rupture * 9 + sin(ct * 0.08) * 3.2
  const vSway = sin(ct * 0.1 + 1.3) * 3.5 + wind * 0.7 + cut * 4.0

  TMP_SIG[0] = lightDir ? round(lightDir[0] * 20) : -12
  TMP_SIG[1] = lightDir ? round(lightDir[1] * 20) : -16
  TMP_SIG[2] = e.d
  TMP_SIG[3] = (phase2 ? 1 : 0) | (big ? 2 : 0)
  TMP_SIG[4] = round(rupture * 20); TMP_SIG[5] = round(pulse * 4)
  TMP_SIG[6] = round(rumpU * 2); TMP_SIG[7] = round(rumpV * 2)
  TMP_SIG[8] = round(chestU * 2); TMP_SIG[9] = round(chestV * 2)
  TMP_SIG[10] = round(headU * 2); TMP_SIG[11] = round(headV * 2)
  TMP_SIG[12] = round(wu * 2); TMP_SIG[13] = round(wv * 2)
  TMP_SIG[14] = round(farHandU * 2); TMP_SIG[15] = round(farHandV * 2)
  TMP_SIG[16] = round(fBackU * 2); TMP_SIG[17] = round(fFrontU * 2)
  TMP_SIG[18] = round(fBackV * 2); TMP_SIG[19] = round(fFrontV * 2)
  TMP_SIG[20] = round(headPitch * 32); TMP_SIG[21] = round(jawAng * 20)
  TMP_SIG[22] = round(wind * 2); TMP_SIG[23] = round(mTailY * 2); TMP_SIG[24] = round(vSway * 2)

  let coreX, coreY, eyeX, eyeY
  if (cache.valid && sigMatches(cache.sig, 25)) {
    coreX = cache.a0; coreY = cache.a1; eyeX = cache.a2; eyeY = cache.a3
  } else {
  applyLight(fig, lightDir)
  fig.begin({ turn: e.d })
  const shape = poly.bind(null, fig)
  const line = (part, ax, ay, bx, by, w = 0.7, end = w) => fig.capsule(ax, ay, bx, by, w, end, part)
  const dot = (part, x, y, w, h = w) => fig.ellipse(x, y, w, h, part)
  const linkChain = (ax, ay, bx, by, sag, n, part = P.brass) => {
    for (let i = 0; i <= n; i++) {
      const q = i / n, cx = ax + (bx - ax) * q, cy = ay + (by - ay) * q - sin(q * PI) * sag
      if (i % 2) line(P.gold, cx, cy + 0.8, cx, cy - 0.8, 0.56)
      else { dot(part, cx, cy, 1.35, 1.55); dot(P.ink, cx, cy, 0.65, 0.8) }
    }
  }

  // 1. WEIGHTED TATTERED LITURGICAL DRAPERY (real overlapping folds, quiet shadows, curved hem weight!).
  const flare = rupture * 13 + abs(flex) * 4
  const mTailX = rumpU - 40 - flare * 0.55 + wind * 2.3
  // Deep wine-crimson tattered chasuble under-drape.
  clothDrape(fig,
    [[chestU - 14, chestV + 16 + rupture * 3], [rumpU - 14, rumpV + 16 + rupture * 4], [rumpU + 4, rumpV + 4]],
    [[mTailX + 4, mTailY + 8], [mTailX + 18, mTailY - 1], [rumpU - 4, 15]],
    { base: P.vestment, dark: P.shadow, lit: P.vestLit }, 3, 3.0
  )
  // Heavy weighted dark slate-indigo ruined liturgical mantle with sculpted fold troughs & rounded lit crests!
  clothDrape(fig,
    [[chestU - 10, chestV + 20 + rupture * 4], [chestU - 28 - flare * 0.3, chestV + 13 + rupture * 7], [rumpU - 22 - flare * 0.3, rumpV + 16 + rupture * 5]],
    [[mTailX - 6, mTailY + 9], [mTailX + 6, mTailY + 1], [mTailX + 19, mTailY + 6], [rumpU - 6, rumpV - 4]],
    { base: P.mantle, dark: P.shadow, lit: P.mantleLit, trim: P.brass }, 4, 3.5
  )

  // Heavy gravity-draped matted shoulder/nape fur clumps (thick organic tufts hugging the hunch, zero spindly needles!).
  for (let i = 0; i < 6; i++) {
    const q = i / 5
    const u = chestU - 7 - (chestU - rumpU + 6) * q
    const v = chestV + 18 - (chestV - rumpV + 8) * q + sin(q * PI) * 8
    furLock(fig, u, v, PI * (1.16 + q * 0.14), 16 + (i % 2) * 5, 6.8 - q * 1.4, 0.35, P.furBack, P.fur, P.shadow)
  }

  // PHASE II DORSAL RUPTURE: Curved organic fractured vertebral / reliquary spurs erupting through the hunched spine!
  if (rupture > 0.05) {
    const spurs = [
      [[chestU - 4, chestV + 18], [chestU - 9, chestV + 31], [chestU - 14, chestV + 44]],
      [[chestU - 14, chestV + 14], [chestU - 24, chestV + 27], [chestU - 36, chestV + 38]],
      [[chestU - 24, chestV + 7], [chestU - 37, chestV + 17], [chestU - 49, chestV + 24]],
      [[chestU - 32, chestV - 2], [chestU - 45, chestV + 5], [chestU - 56, chestV + 10]],
    ]
    for (let i = 0; i < spurs.length; i++) {
      const [p0, p1, p2] = spurs[i]
      const m1 = [p0[0] + (p1[0] - p0[0]) * rupture, p0[1] + (p1[1] - p0[1]) * rupture]
      const m2 = [p0[0] + (p2[0] - p0[0]) * rupture, p0[1] + (p2[1] - p0[1]) * rupture]
      const r0 = 3.6 - i * 0.35
      splineRibbon(fig, [[p0[0], p0[1], r0 * 1.15, r0 * 1.15], [m1[0], m1[1], r0 * 0.6, r0 * 0.5]], P.ember, 2)
      splineRibbon(fig, [[p0[0], p0[1], r0, r0 * 0.9], [m1[0], m1[1], r0 * 0.65, r0 * 0.55], [m2[0], m2[1], 0.7, 0.55]], P.bone, 3)
      splineRibbon(fig, [[p0[0] + 0.8, p0[1] + 0.8, r0 * 0.45, 0.2], [m1[0] + 0.5, m1[1] + 0.5, r0 * 0.32, 0.15], [m2[0], m2[1], 0.4, 0.15]], P.boneLit, 3)
      if (i < 2) {
        line(P.iron, m1[0] - 5 * rupture, m1[1] - 3 * rupture, m1[0] + 5 * rupture, m1[1] + 3.5 * rupture, 1.15, 0.7)
        line(P.gold, m1[0] - 3 * rupture, m1[1] - 1.8 * rupture, m1[0] + 3 * rupture, m1[1] + 2.2 * rupture, 0.55)
      }
    }
  }

  // 2. ANATOMICAL DIGITIGRADE HIND LEGS (curved haunches, knees, hocks, shackle & grounded split hooves!).
  for (const s of [-1, 1]) {
    const far = s < 0, pL = far ? P.legFar : P.hide
    const hipU = rumpU + s * 9.5
    const footU = rumpU + (far ? fBackU : fFrontU)
    const footV = far ? fBackV : fFrontV
    const kneeU = hipU + 14.5 + (footU - hipU + 4) * 0.45, kneeV = rumpV * 0.67
    const hockU = footU - 7.5, hockV = footV + 16
    limbSegment(fig, hipU, rumpV, kneeU, kneeV, PROF_CLERIC_THIGH, pL, far ? 0 : P.hideLit, far ? 0 : P.sinew)
    limbSegment(fig, kneeU, kneeV, hockU, hockV, PROF_CLERIC_SHIN, pL, far ? 0 : P.hideLit)
    limbSegment(fig, hockU, hockV, footU, footV, PROF_CLERIC_META, pL)
    if (!far) {
      // Bony calcaneus hock spur + curved rear shin fur locks.
      splineRibbon(fig, [[hockU, hockV + 1, 2.2, 1.8], [hockU - 5.2, hockV + 3.2, 0.8, 0.6]], P.bone, 2)
      furLock(fig, kneeU - 3, kneeV - 2, -2.15, 13, 3.6, 0.25, P.fur, P.hide, P.furBack)
      // Riveted ankle iron & brass shackle.
      const su = hockU + (footU - hockU) * 0.55, sv = hockV + (footV - hockV) * 0.55
      line(P.iron, su - 3.8, sv + 1.6, su + 4.2, sv - 0.8, 2.0)
      line(P.brass, su - 3.0, sv + 2.0, su + 3.6, sv - 0.2, 0.72)
      // Sculpted split taloned elk hoof gripping the flagstones.
      splineRibbon(fig, [
        [footU - 4.5, footV + 1.5, 2.5, 4.2],
        [footU + 2.5, footV - 0.5, 2.4, 3.8],
        [footU + 11.5, footV - 4.2, 1.1, 0.9]
      ], P.bone, 3)
      line(P.ink, footU + 4, footV - 2.2, footU + 9.5, footV - 4.6, 0.65)
    } else {
      splineRibbon(fig, [[footU - 4, footV + 1, 2.2, 3.6], [footU + 9.5, footV - 4.2, 1.0, 0.9]], P.boneFar, 2)
    }
  }

  // 3. WITHERED SKELETAL RIGHT ARM (anatomical gnarled bone-arm foil to the immense left claw-arm!).
  fig.limb(chestU + 8, chestV - 3, farHandU, farHandV, 33, 31, -1, 4.4, 2.8, 2.0, P.legFar)
  const { ju: fElU, jv: fElV } = fig.joint
  limbSegment(fig, chestU + 8, chestV - 3, fElU, fElV, [[0, 4.8, 4.0, 0], [0.5, 3.4, 2.8, 0.8], [1, 3.0, 2.6, 0]], P.legFar, P.hide)
  limbSegment(fig, fElU, fElV, farHandU, farHandV, [[0, 3.1, 2.6, 0], [0.45, 2.4, 2.0, -0.7], [1, 2.0, 1.8, 0]], P.legFar, P.boneFar)
  dot(P.boneFar, fElU - 1, fElV + 1, 2.8, 2.4)
  // Weighted tattered sleeve rag draping from withered elbow.
  clothDrape(fig,
    [[fElU - 2.5, fElV - 1.5], [fElU + 3.5, fElV - 2.5]],
    [[fElU - 6 + wind * 0.7, fElV - 18], [fElU + 1.5 + wind * 0.9, fElV - 22]],
    { base: P.vestment, dark: P.shadow }, 1, 1.5
  )
  for (let j = 0; j < 3; j++) {
    const a1 = -0.55 - j * 0.34
    splineRibbon(fig, [
      [farHandU, farHandV, 1.4, 1.2],
      [farHandU + cos(a1) * 6.0, farHandV + sin(a1) * 6.0, 1.05, 0.85],
      [farHandU + cos(a1 - 0.45) * 12, farHandV + sin(a1 - 0.45) * 12, 0.45, 0.4]
    ], P.boneFar, 2)
  }

  // 4. WRAPPED TORSO MUSCULATURE, ABDOMEN & WEIGHTED CHASUBLE STRIPS.
  // Sculpted organic curved spine-to-thorax body contour (arched barrel chest narrowing into taut belly!).
  splineRibbon(fig, [
    [rumpU, rumpV + 3, 12.0, 11.2],
    [(rumpU + chestU) * 0.5 - 3, (rumpV + chestV) * 0.5 - 2, 13.5, 12.2],
    [chestU - 1, chestV - 2, 20.5, 19.5]
  ], P.hide, 4)
  // Curved oblique & serratus muscle folds wrapping the lower abdomen.
  splineRibbon(fig, [
    [rumpU + 4, rumpV - 2, 5.5, 6.2],
    [(rumpU + chestU) * 0.5 + 1, (rumpV + chestV) * 0.5 - 8, 7.2, 8.2],
    [chestU + 4, chestV - 14, 9.0, 9.5]
  ], P.sinew, 3)
  // Weighted tattered ecclesiastical chasuble strips hanging below the rib vault.
  for (let j = 0; j < 3; j++) {
    const sw = sin(ct * 0.088 + j * 1.2) * 3.2 + wind * 0.6
    const sx = chestU - 4 + j * 6.5, sy = chestV - 20
    const slen = 23 + (j === 1 ? 10 : j === 0 ? 4 : 0)
    splineRibbon(fig, [
      [sx, sy, 2.2, 2.0],
      [sx + sw * 0.4, sy - slen * 0.5, 1.9, 1.7],
      [sx + sw, sy - slen, 1.1, 0.9]
    ], j === 1 ? P.vestment : P.mantle, 3)
  }

  // Aged brass ruined cathedral collar-arch behind the hunched nape.
  splineRibbon(fig, [
    [chestU - 14, chestV + 10, 3.0, 3.0],
    [chestU - 2, chestV + 16, 3.2, 2.8],
    [chestU + 10, chestV + 18, 2.4, 2.2]
  ], P.iron, 3)
  splineRibbon(fig, [
    [chestU - 13, chestV + 11.5, 1.8, 1.6],
    [chestU - 2, chestV + 17.5, 2.0, 1.6],
    [chestU + 9, chestV + 19.2, 1.5, 1.3]
  ], P.brass, 3)
  linkChain(chestU - 15, chestV + 11, chestU - 22 + wind * 1.3, chestV - 11 - rupture * 4, 2, 6, P.brass)

  // 5. CATHEDRAL RIB VAULT & UNCLUTTERED MOLTEN CORE (cleanly ruptures open in Phase II!).
  const cx = chestU + 10.5 + rupture * 4.5
  const cy = chestV - 3.5 + rupture * 2.0
  // Deep quiet dark thoracic reliquary hollow!
  dot(P.ink, cx + rupture * 2.5, cy, 15.0 + rupture * 6.8, 21.0 + rupture * 4.5)
  dot(P.coreDark, cx + 1.8 + rupture * 3.0, cy, 12.0 + rupture * 6.2, 17.5 + rupture * 4.0)
  // Sculpted molten core: subtle recessed crimson-amber fissure in Phase I -> CLEAN, UNCLUTTERED blazing furnace heart in Phase II!
  const coreRx = 3.2 + rupture * 6.8 + pulse * (0.5 + rupture * 1.2)
  const coreRy = 7.0 + rupture * 7.4 + pulse * (0.7 + rupture * 1.1)
  dot(P.ember, cx + 2.6 + rupture * 3.0, cy, coreRx, coreRy)
  if (rupture > 0.1) {
    dot(P.molten, cx + 3.2 + rupture * 3.4, cy + 0.5, coreRx * 0.68, coreRy * 0.70)
    dot(P.whiteHot, cx + 3.6 + rupture * 3.6, cy + 1.0, coreRx * (0.34 + rupture * 0.14), coreRy * (0.36 + rupture * 0.12))
  } else {
    dot(P.molten, cx + 2.8, cy + 0.5, 1.8 + pulse * 0.4, 4.2 + pulse * 0.5)
  }

  // 4 pairs of BOLD GRACEFULLY CURVED Gothic cathedral arch-ribs wrapping the thorax!
  // In Phase II, ribs burst cleanly FAR OUTWARD (+18..24px!) with crisp dark ink contours framing the uncluttered core!
  for (let i = 0; i < 4; i++) {
    const ry = cy + 14.5 - i * 8.8
    const wRib = 16.5 - abs(i - 1.3) * 2.2
    const curveDir = i < 2 ? 1 : -1
    const splayY = (1.5 - i) * 9.8 * rupture
    const jutX = (18.0 + (i === 1 || i === 2 ? 5.5 : 1.5)) * rupture
    const fBaseX = cx + 6.5, fBaseY = ry + 1.8
    const fMidX = fBaseX + 4.8 + jutX * 0.55, fMidY = ry + splayY * 0.58 + curveDir * 3.0 * rupture
    const fTipX = fBaseX + 6.8 + jutX * 1.02, fTipY = ry - 1.0 + splayY * 1.35 + curveDir * 6.5 * rupture
    splineRibbon(fig, [[fBaseX, fBaseY, 3.0, 2.8], [fMidX, fMidY, 2.5, 2.3], [fTipX, fTipY, 1.4, 1.2]], P.ink, 3)
    splineRibbon(fig, [[fBaseX, fBaseY, 2.2, 2.0], [fMidX, fMidY, 1.8, 1.6], [fTipX, fTipY, 0.9, 0.75]], P.boneFar, 3)
    const nBaseX = cx - 13.0, nBaseY = ry + 3.0
    const nMidX = cx - 1.5 + rupture * 4.0, nMidY = ry + 5.8 + splayY * 0.65
    const nTipX = cx + wRib * 0.65 + jutX * 0.94, nTipY = ry - 0.5 + splayY * 1.32 + curveDir * 6.2 * rupture
    splineRibbon(fig, [[nBaseX, nBaseY, 3.8, 3.5], [nMidX, nMidY, 3.4, 3.1], [nTipX, nTipY, 1.7, 1.4]], P.ink, 3)
    splineRibbon(fig, [[nBaseX, nBaseY, 2.9, 2.6], [nMidX, nMidY, 2.55, 2.25], [nTipX, nTipY, 1.05, 0.85]], P.bone, 3)
    splineRibbon(fig, [[nMidX - 0.8, nMidY + 0.9, 1.2, 0.45], [nTipX, nTipY + 0.5, 0.58, 0.2]], P.boneLit, 3)
  }

  // Slender dark-iron & tarnished-brass cathedral sternum clasp (locks ribs cleanly in P1 -> shatters in P2!).
  if (rupture < 0.72) {
    const spread = rupture * 16, clX = cx + 6.5 + rupture * 5
    splineRibbon(fig, [[clX, cy + 14 + spread, 1.6, 1.6], [clX + 0.6, cy + 3 + spread, 1.8, 1.7]], P.iron, 2)
    splineRibbon(fig, [[clX + 0.6, cy - 3 - spread, 1.7, 1.7], [clX, cy - 13 - spread, 1.5, 1.4]], P.iron, 2)
    line(P.brass, clX, cy + 12 + spread, clX + 0.4, cy + 4 + spread, 0.7)
    line(P.gold, clX - 2.2, cy + 8.5 + spread, clX + 3.0, cy + 8.5 + spread, 0.68)
    line(P.brass, clX + 0.4, cy - 4 - spread, clX, cy - 11 - spread, 0.7)
  } else {
    const clX = cx + 13
    splineRibbon(fig, [[clX - 2, cy + 17, 2.4, 2.0], [clX + 9, cy + 27, 1.6, 1.4]], P.iron, 2)
    line(P.brass, clX - 1, cy + 18, clX + 8, cy + 26, 0.7)
    const swingC = sin(ct * 0.13) * 4.5 + wind * 0.9
    linkChain(cx + 5, cy - 15, cx + 12 + swingC, cy - 33, 2, 6, P.brass)
    splineRibbon(fig, [[cx + 11 + swingC, cy - 32, 3.0, 2.6], [cx + 9 + swingC, cy - 41, 1.8, 1.6]], P.brass, 2)
  }

  // 6. SINUOUS ANATOMICAL NECK + GNARLED NATURALLY BRANCHING S-CURVED ELK ANTLERS!
  // Sculpt curved sinewy neck seamlessly bridging hunched chest into the prominent elk cranium.
  splineRibbon(fig, [
    [chestU + 3, chestV + 9, 11.2, 10.2],
    [(chestU + headU) * 0.5 - 1, (chestV + headV) * 0.5 + 3, 9.2, 8.2],
    [headU - 5, headV - 1, 7.2, 6.4]
  ], P.hide, 4)
  splineRibbon(fig, [
    [chestU + 6, chestV + 4, 5.2, 4.8],
    [headU - 4, headV - 5, 4.0, 3.5]
  ], P.sinew, 3)
  for (let i = 0; i < 4; i++) {
    const q = i / 3
    furLock(fig, chestU + (headU - chestU - 10) * q, chestV + 13 + (headV - chestV - 8) * q,
      2.65 + i * 0.08, 15 + (i % 2) * 4, 3.8, -0.3, P.fur, P.hide, P.furBack)
  }

  // Articulated skull pitch & dynamic mobile jaw opening!
  const hAx = round(headU - 4), hAy = round(headV + 2)
  const hrx = hAx * cos(headPitch) - hAy * sin(headPitch)
  const hry = hAy * cos(headPitch) + hAx * sin(headPitch)
  fig.reframe({ rot: e.d * headPitch })

  // GNARLED NATURALLY BRANCHING ELK ANTLERS (thick organic coronet burrs -> graceful S-curves -> fine curved tines!).
  // ZERO straight ruler V-sticks! Every main beam & branching tine is a smooth organic multi-point Catmull-Rom curve!
  const drawOrganicAntler = (near) => {
    const pB = near ? P.bone : P.boneFar
    const pL = near ? P.boneLit : P.ash
    const ox = hrx + (near ? 1.5 : -4.0), oy = hry + 11.5
    if (near) {
      // Main sweeping near elk beam: thick knobby burr -> curves forward-up -> sweeps elegantly back-up into royal crown!
      const beam = [
        [ox, oy, 6.2, 5.4],
        [ox + 5, oy + 14, 4.6, 3.9],
        [ox + 15, oy + 28, 3.8, 3.2],
        [ox + 21, oy + 44, 3.0, 2.5],
        [ox + 18, oy + 61, 2.2, 1.8],
        [ox + 11, oy + 76, 1.35, 1.1],
        [ox + 15, oy + 87, 0.6, 0.5],
      ]
      curvedMuscle(fig, beam, pB, pL, P.boneFar, 4)
      // Curved organic brow tine sweeping forward over the elk skull brow!
      curvedMuscle(fig, [
        [ox + 4, oy + 12, 2.6, 2.2],
        [ox + 14, oy + 17, 1.8, 1.5],
        [ox + 24, oy + 24, 1.1, 0.9],
        [ox + 28, oy + 33, 0.5, 0.42]
      ], pB, pL, 0, 3)
      // Curved bez tine sweeping upward-inward from mid-beam!
      curvedMuscle(fig, [
        [ox + 14, oy + 27, 2.5, 2.1],
        [ox + 9, oy + 41, 1.7, 1.4],
        [ox + 2, oy + 53, 1.0, 0.85],
        [ox + 5, oy + 64, 0.5, 0.42]
      ], pB, pL, 0, 3)
      // Curved outer trez fork + royal crown tines!
      curvedMuscle(fig, [
        [ox + 20, oy + 43, 2.2, 1.9],
        [ox + 30, oy + 51, 1.45, 1.2],
        [ox + 35, oy + 62, 0.85, 0.7],
        [ox + 33, oy + 72, 0.48, 0.4]
      ], pB, pL, 0, 3)
      curvedMuscle(fig, [
        [ox + 17, oy + 60, 1.7, 1.5],
        [ox + 26, oy + 68, 1.1, 0.95],
        [ox + 28, oy + 79, 0.5, 0.42]
      ], pB, pL, 0, 3)
      curvedMuscle(fig, [
        [ox + 12, oy + 73, 1.3, 1.1],
        [ox + 4, oy + 81, 0.85, 0.72],
        [ox + 1, oy + 89, 0.45, 0.38]
      ], pB, pL, 0, 3)

      // Gold wire coils tightly wrapping natural fork knots!
      for (const [wx, wy, r] of [[ox + 4.5, oy + 11.5, 4.3], [ox + 15, oy + 28.5, 3.4], [ox + 20.5, oy + 44, 2.7]]) {
        for (let k = -1; k <= 1; k++) line(P.gold, wx - r, wy + k * 1.8 - 1.2, wx + r, wy + k * 1.8 + 1.2, 0.62)
      }
      // Subtle swaying brass votive censer fragment + narrow crimson liturgical prayer-ribbon!
      const vx = ox + 21, vy = oy + 21
      line(P.gold, vx, vy, vx + vSway * 0.55, vy - 11, 0.5)
      splineRibbon(fig, [
        [vx + vSway * 0.55, vy - 10, 1.8, 1.8],
        [vx + vSway * 0.7, vy - 16.5, 1.1, 1.1]
      ], P.brass, 2)
      splineRibbon(fig, [
        [vx - 4, vy - 1, 1.3, 1.1],
        [vx - 6 + vSway * 0.7, vy - 10, 1.1, 0.9],
        [vx - 8 + vSway, vy - 19, 0.55, 0.45]
      ], P.vestment, 3)
    } else {
      // Far asymmetric elk antler curving gracefully back & high across the blood moon!
      const beam = [
        [ox, oy, 4.8, 4.2],
        [ox - 9, oy + 15, 3.7, 3.2],
        [ox - 20, oy + 31, 3.0, 2.6],
        [ox - 28, oy + 49, 2.3, 2.0],
        [ox - 25, oy + 67, 1.7, 1.4],
        [ox - 16, oy + 82, 1.0, 0.85],
        [ox - 12, oy + 91, 0.5, 0.42],
      ]
      curvedMuscle(fig, beam, pB, pL, 0, 4)
      curvedMuscle(fig, [
        [ox - 8, oy + 14, 2.2, 1.9],
        [ox - 20, oy + 20, 1.5, 1.25],
        [ox - 28, oy + 30, 0.9, 0.75],
        [ox - 31, oy + 40, 0.48, 0.4]
      ], pB, pL, 0, 3)
      curvedMuscle(fig, [
        [ox - 19, oy + 30, 2.1, 1.8],
        [ox - 12, oy + 44, 1.4, 1.2],
        [ox - 8, oy + 58, 0.85, 0.7],
        [ox - 11, oy + 68, 0.45, 0.4]
      ], pB, pL, 0, 3)
      curvedMuscle(fig, [
        [ox - 27, oy + 48, 1.9, 1.6],
        [ox - 36, oy + 58, 1.2, 1.0],
        [ox - 39, oy + 71, 0.5, 0.42]
      ], pB, pL, 0, 3)
      curvedMuscle(fig, [
        [ox - 24, oy + 66, 1.4, 1.2],
        [ox - 31, oy + 77, 0.8, 0.7],
        [ox - 30, oy + 86, 0.45, 0.38]
      ], pB, pL, 0, 3)
      for (const [wx, wy, r] of [[ox - 9, oy + 15, 3.6], [ox - 20, oy + 31, 2.9]]) {
        line(P.brass, wx - r, wy - 1, wx + r, wy + 1.2, 0.65)
      }
    }
  }
  drawOrganicAntler(false)
  drawOrganicAntler(true)

  // Ruined hood/mantle cloth clinging organically to back of the occiput + wet jaw throat cavity!
  clothDrape(fig,
    [[hrx - 10, hry + 8], [hrx - 2, hry + 9]],
    [[hrx - 16, hry - 4], [hrx - 4, hry - 6]],
    { base: P.mantle, dark: P.shadow }, 1, 1.0
  )
  // Stretched wet crimson throat & sinew cords revealed when the mobile elk jaw hinges open!
  const jawGap = abs(jawAng) * 22
  shape(P.ink, hrx - 2, hry + 1, hrx + 21, hry - 1, hrx + 18, hry - 5 - jawGap, hrx - 4, hry - 7)
  shape(P.coreDark, hrx + 1, hry, hrx + 14, hry - 1.5, hrx + 12, hry - 4 - jawGap * 0.85, hrx - 1, hry - 5.5)
  if (rupture > 0.15) {
    shape(P.ember, hrx + 2, hry - 1, hrx + 9, hry - 2, hrx + 7, hry - 4 - jawGap * 0.45, hrx + 1, hry - 4.5)
  }
  line(P.sinew, hrx + 5, hry - 0.5, hrx + 4.5, hry - 3.5 - jawGap * 0.72, 1.4, 0.85)
  line(P.flesh, hrx + 9, hry - 1.0, hrx + 8, hry - 3.2 - jawGap * 0.72, 0.72, 0.45)

  // 7. IMMENSE ANATOMICAL TORN LEFT CLAW-ARM (curved organic musculature + curved hooked talons!).
  fig.reframe({ rot: 0 })
  const shLU = chestU - 11, shLV = chestV - 1
  const eu = bp ? (shLU * 0.48 + wu * 0.52 - 18) : (chestU - 28 + curl * 12 + cut * 27)
  const ev = bp ? max(14, shLV * 0.5 + wv * 0.5 + 12) : (chestV * 0.56 + curl * 42)
  const rWr = big ? 8.2 : 5.4

  // Bespoke anatomical muscle-contoured upper arm & swollen brachioradialis forearm (ZERO tubular pipes!).
  limbSegment(fig, shLU, shLV, eu, ev, big ? PROF_CLERIC_UARM : PROF_CLERIC_BRKU, P.hide, P.hideLit, P.furBack)
  limbSegment(fig, eu, ev, wu, wv, big ? PROF_CLERIC_FARM : PROF_CLERIC_BRKF, P.hide, P.hideLit, P.furBack)
  // Twisted organic biceps/brachioradialis sinew wraps hugging the 3D arm torsion (curved, NOT straight bars!).
  splineRibbon(fig, [
    [shLU - 5, shLV - 3, 4.2, 3.6],
    [shLU * 0.42 + eu * 0.58 + 3.5, shLV * 0.42 + ev * 0.58 - 2, 4.8, 4.2],
    [eu + 2.5, ev + 4, 3.2, 2.8]
  ], P.sinew, 4)
  splineRibbon(fig, [
    [eu - 2, ev + 3.5, 3.6, 3.2],
    [eu * 0.48 + wu * 0.52 + 3.0, ev * 0.48 + wv * 0.52 + 3.5, 4.0, 3.2],
    [wu + 0.5, wv + 2.5, 2.4, 2.0]
  ], P.sinew, 4)
  // Pale stretched curved tendon cords weaving subtly across the twisted muscle!
  splineRibbon(fig, [[shLU - 3, shLV - 4, 1.0, 0.8], [shLU * 0.45 + eu * 0.55 + 2.5, shLV * 0.45 + ev * 0.55 - 1, 0.9, 0.7], [eu + 2, ev + 5, 0.65, 0.5]], P.flesh, 3)
  if (rupture > 0.15 && big) {
    splineRibbon(fig, [[shLU - 3, shLV - 3, 1.3 * rupture, 1.0 * rupture], [eu + 2, ev + 4, 0.8 * rupture, 0.6 * rupture]], P.ember, 3)
    splineRibbon(fig, [[eu, ev + 3, 1.1 * rupture, 0.8 * rupture], [wu, wv + 2, 0.6 * rupture, 0.5 * rupture]], P.ember, 3)
  }

  // Ruined curved ecclesiastical shoulder plate + curved shaggy elbow fur clumps + draped blood-cloth!
  splineRibbon(fig, [
    [shLU - 11, shLV + 6, 4.2, 3.6],
    [shLU - 1, shLV + 11, 4.8, 4.2],
    [shLU + 9, shLV + 6, 3.6, 3.2]
  ], P.iron, 3)
  splineRibbon(fig, [[shLU - 8, shLV + 10, 1.6, 0.8], [shLU + 5, shLV + 10.5, 1.3, 0.7]], P.steel, 3)
  line(P.brass, shLU - 10, shLV + 4.5, shLU + 8, shLV + 4.5, 1.0)
  if (big) {
    for (let j = 0; j < 4; j++) {
      furLock(fig, eu - 7, ev + 7 - j * 4.5, PI * 1.06 + j * 0.08, 16 + (j % 2) * 5, 3.6, 0.3, P.fur, P.hide, P.furBack)
    }
    clothDrape(fig,
      [[eu - 4, ev - 4], [eu + 5, ev - 5]],
      [[eu - 10 + wind * 1.1, ev - 24], [eu - 2 + wind * 1.4, ev - 28]],
      { base: P.vestment, dark: P.shadow, trim: P.gold }, 1, 2.0
    )
  } else {
    splineRibbon(fig, [[eu - 2, ev + 2, 2.2, 1.8], [eu - 9, ev + 10, 0.7, 0.6]], P.bone, 2)
  }

  // Broken iron & brass manacle riveted around the swollen wrist + snapped hanging chain.
  const adx = wu - eu, ady = wv - ev, adl = Math.hypot(adx, ady) || 1
  const wnx = -ady / adl * (rWr + 0.8), wny = adx / adl * (rWr + 0.8)
  const wx = wu - adx / adl * 5.5, wy = wv - ady / adl * 5.5
  line(P.ink, wx - wnx, wy - wny, wx + wnx, wy + wny, 3.1)
  line(P.iron, wx - wnx * 0.9, wy - wny * 0.9, wx + wnx * 0.9, wy + wny * 0.9, 2.1)
  line(P.brass, wx - wnx * 0.85 + 0.6, wy - wny * 0.85 + 0.6, wx + wnx * 0.85 + 0.6, wy + wny * 0.85 + 0.6, 0.75)
  linkChain(wx - wnx * 0.5, wy - wny * 0.5, wx - wnx * 0.5 - 6 + wind * 1.2, max(4, wy - wny * 0.5 - 14), 1.5, 4, P.iron)

  // IMMENSE TORN ARTICULATED CLAW (knuckled beast palm + 4 gracefully curved, hooked bone talons!).
  const cSz = big ? 14.8 : 9.2
  const splay = 0.25 + prep * 0.22 + cut * 0.14
  dot(P.hide, wu + 3.5, wv, cSz * 0.74, cSz * 0.58)
  dot(P.sinew, wu + 5.5, wv - 1.5, cSz * 0.48, cSz * 0.36)
  for (let j = 0; j < 4; j++) {
    const baseU = wu + cSz * (0.58 - j * 0.26), baseV = wv + cSz * (0.34 - j * 0.24)
    const ang1 = 0.22 - j * splay - (slamming ? 0.12 : 0)
    const len1 = cSz * (0.86 - j * 0.08)
    const midU = baseU + cos(ang1) * len1, midV = baseV + sin(ang1) * len1
    const ang2 = ang1 - 0.38 - cut * 0.16, ang3 = ang2 - 0.42
    const len2 = cSz * (0.58 - j * 0.05), len3 = cSz * (0.52 - j * 0.04)
    const c2U = midU + cos(ang2) * len2, c2V = midV + sin(ang2) * len2
    const tipU = c2U + cos(ang3) * len3, tipV = c2V + sin(ang3) * len3
    // Flayed knuckle phalanx.
    splineRibbon(fig, [
      [baseU, baseV, big ? 3.1 : 2.1, big ? 2.8 : 1.9],
      [midU, midV, big ? 2.4 : 1.6, big ? 2.2 : 1.5]
    ], P.hide, 2)
    dot(P.bone, midU, midV, big ? 2.3 : 1.5)
    // Gracefully hooked tapering bone claw (5-point curved spline, ZERO stiff triangles!).
    curvedMuscle(fig, [
      [midU, midV, big ? 2.3 : 1.5, big ? 2.1 : 1.4],
      [c2U, c2V, big ? 1.55 : 1.0, big ? 1.3 : 0.85],
      [tipU, tipV, 0.55, 0.45]
    ], P.bone, P.boneLit, 0, 3)
  }
  // Curved hooked thumb dewclaw.
  curvedMuscle(fig, [
    [wu + 2, wv + cSz * 0.45, 2.3, 2.0],
    [wu + cSz * 0.48, wv + cSz * 0.78, 1.5, 1.3],
    [wu + cSz * 0.78, wv + cSz * 0.82, 0.55, 0.45]
  ], P.bone, P.boneLit, 0, 2)

  // 8. POST-CLASSIFY ROW-SCULPTED ELK CRANIUM, SEPARATED MOBILE JAW & PIXEL RETOUCH!
  finishSculpt(fig, () => {
    // Stamp separated mobile lower jaw FIRST, then prominent elk cranium on top!
    paintMask(fig, MASK_CLERIC_JAW, tmap, hAx + 3, hAy - 2.5, headPitch + jawAng, 1, true)
    paintMask(fig, MASK_CLERIC_SKULL, tmap, hAx + 1, hAy + 3.5, headPitch, 1, true)
    // Record world-aligned eye glint position for emissive spark!
    const eLocalU = 7.5, eLocalV = 6.0
    const eu2 = hAx + eLocalU * cos(headPitch) - eLocalV * sin(headPitch)
    const ev2 = hAy + eLocalU * sin(headPitch) + eLocalV * cos(headPitch)
    fig.at(eu2, ev2, PT_EYE)
    // Connected stepped highlight clusters & subtle reflected bounce edges on weighted mantle & arm!
    addBounceRim(fig, [P.mantle, P.shadow], fig.info.key0[P.mantle] + 3, 3)
    addBounceRim(fig, [P.hide, P.sinew], fig.info.key0[P.hide] + 3, 3)
  })

  fig.at(cx + 3.5 + rupture * 3.8, cy + 0.5, PT)
  coreX = PT[0]; coreY = PT[1]
  eyeX = PT_EYE[0]; eyeY = PT_EYE[1]
  cache.a0 = coreX; cache.a1 = coreY; cache.a2 = eyeX; cache.a3 = eyeY
  sigStore(cache.sig, 25)
  cache.valid = true
  }

  const rx = round(e.x), ry = round(e.y - e.offset)
  drawFig(r, fig, alt, rx, ry, 0.376, e.flash > 0, false)

  // Crisp palette-matched emissive accents (real bloom on uncluttered molten furnace heart + sunken skull eye!).
  if (e.flash <= 0) {
    const b = r.batch
    const ex = rx + round(coreX), ey = ry + round(coreY)
    STY_CLERIC_CORE.emis = round(100 + rupture * 34 + pulse * 18)
    b.style(STY_CLERIC_CORE)
    if (rupture < 0.25) {
      b.rect(ex - 1, ey - 5, 2, 3, 0xffb446)
      b.rect(ex, ey - 1, 2, 4, 0xffedd2)
      b.rect(ex - 1, ey + 4, 2, 3, 0xd8692a)
    } else {
      // Clean faceted glowing furnace heart (uncluttered!) + subtle rising cinders.
      b.rect(ex - 2, ey - 8, 4, 16, 0xd8692a)
      b.rect(ex - 4, ey - 5, 8, 10, 0xd8692a)
      b.rect(ex - 2, ey - 5, 4, 10, 0xffb446)
      b.rect(ex - 3, ey - 3, 6, 6, 0xffb446)
      b.rect(ex - 1, ey - 3, 2, 6, 0xffedd2)
      b.rect(ex - 2, ey - 1, 4, 2, 0xffedd2)
      for (let j = 0; j < 6; j++) {
        const u = ((t * 0.028 + j * 0.17) % 1)
        const sx = ex + round(sin(j * 9.3 + u * 6) * (7 + u * 5) - e.d * u * 5)
        const sy = ey - round(6 + u * 30)
        b.rect(sx, sy, u < 0.4 ? 2 : 1, 1, u < 0.3 ? 0xffedd2 : u < 0.7 ? 0xffb446 : 0xd8692a)
      }
    }
    b.rect(rx + round(eyeX), ry + round(eyeY), 2, 1, phase2 ? 0xffedd2 : 0xffb446)
    b.style(S_EMIS0)
  }
}

// =================================================================================================
// 6. BOSS 2 PHASE 2 — FATHER VALEN, BLOOD-DRUNK WEREWOLF BEAST (~104px!)
// Unmistakably lupine: larger row-sculpted expressive wolf cranium with sloping brow-to-muzzle stop,
// fleshy dog nose, staggered fangs & separately hinged mobile jaw; layered curved mane clumps flowing
// into hunched shoulders & visible ribcage; modeled dark-furred haunch & readable far hind leg;
// thick curved muscular forearms & strong clawed paws; torn split ivory stole & Broken Sun Medallion.
// =================================================================================================
const WOLF_FIG = (() => {
  const fig = createFigure({
    size: [236, 196], root: [118, 178], march: 32, maxRects: 6800, outline: INK, selout: true, light: [-0.58, -0.82],
    parts: {
      cassockFar: { ramp: R_COAT, dim: 1, seam: false },
      cassock:    { ramp: R_COAT, base: 2, seam: false },
      lining:     { ramp: R_WINE, base: 2, seam: false },
      furFar:     { ramp: R_FUR, dim: 1, seam: false },
      fur:        { ramp: R_FUR, base: 1, seam: false },
      furLit:     { ramp: R_FUR, base: 3, seam: false },
      hideFar:    { ramp: R_HIDE, dim: 1, seam: false },
      hide:       { ramp: R_HIDE, base: 1, seam: false },
      hideLit:    { ramp: R_HIDE, base: 3, seam: false },
      sinew:      { ramp: R_WINE, base: 2, seam: false },
      flesh:      { ramp: R_SKIN, base: 2, seam: false },
      strap:      { ramp: R_LEATHER, base: 2, seam: false },
      iron:       { ramp: R_STEEL, base: 3, finish: 'metal', seam: false },
      plate:      { ramp: R_STEEL, base: 4, finish: 'metal', seam: false },
      brass:      { ramp: R_BRASS, base: 3, finish: 'gloss', seam: false },
      gold:       { ramp: [R_BRASS[4]], flat: true },
      goldHi:     { ramp: [R_BRASS[5]], flat: true },
      stole:      { ramp: R_BONE, base: 4, seam: false },
      stoleShade: { ramp: R_BONE, base: 2, seam: false },
      boneFar:    { ramp: R_BONE, dim: 1, seam: false },
      bone:       { ramp: R_BONE, base: 3, finish: 'gloss', seam: false },
      ivory:      { ramp: [R_BONE[5]], flat: true },
      ash:        { ramp: [R_BONE[3]], flat: true },
      ink:        { ramp: [INK], flat: true },
      eye:        { ramp: [0xff5232], flat: true },
      eyeHot:     { ramp: [0xffe4a8], flat: true },
    }
  })
  const P = fig.part
  const tmap = buildToneMap(fig, {
    coat: P.cassock, wine: P.lining, fur: P.fur, hide: P.hide,
    skin: P.flesh, leather: P.strap, steel: P.iron, brass: P.brass,
    bone: P.stole, ember: P.eye, hot: P.eyeHot
  })
  return { fig, alt: makeAltPalettes(fig), tmap, cache: makeSingletonCache() }
})()

const PROF_WOLF_HAUNCH = [[0, 11.4, 9.8, 0], [0.35, 11.0, 9.2, 1.8], [0.75, 7.8, 6.4, 0.8], [1, 6.4, 5.4, 0]]
const PROF_WOLF_SHIN   = [[0, 6.4, 5.8, 0], [0.35, 6.2, 7.2, -1.6], [0.78, 4.4, 3.8, -0.7], [1, 3.8, 3.3, 0]]
const PROF_WOLF_META   = [[0, 3.9, 3.6, 0], [0.55, 3.3, 3.0, -0.5], [1, 3.4, 3.1, 0]]
const PROF_WOLF_UARM   = [[0, 10.6, 9.2, 0], [0.38, 10.2, 8.6, 1.5], [0.78, 7.8, 6.8, 0.6], [1, 7.0, 6.2, 0]]
const PROF_WOLF_FARM   = [[0, 7.6, 6.8, 0], [0.3, 8.2, 7.2, -1.2], [0.72, 6.2, 5.4, -0.5], [1, 5.4, 4.8, 0]]
const PROF_WOLF_FARU   = [[0, 8.4, 7.4, 0], [0.42, 7.8, 6.8, 1.0], [1, 5.6, 5.0, 0]]
const PROF_WOLF_FARF   = [[0, 6.0, 5.4, 0], [0.35, 6.4, 5.6, -0.8], [1, 4.6, 4.0, 0]]

function drawValenBeast(r, e, t, lightDir) {
  const { fig, alt, tmap, cache } = WOLF_FIG
  const P = fig.part
  const bp = e.pose
  const ct = bp ? bp.time : t
  const f = e.age || 0, m = e.act || 'idle', a = e.attack, step = e.stride || 0
  const walk = abs(e.vx || 0) > 0.22, kneel = m === 'kneel', swing = m === 'swing', hurt = m === 'hurt'
  const prep = swing ? clamp(f / max(1, a.wind - 3)) ** 1.15 : 0
  const cut = swing ? clamp((f - a.wind + 3) / 5) : 0
  const howl = bp ? bp.howl : (m === 'change' ? sin(f * PI / 78) : 0)
  const grow = bp ? bp.grow : (m === 'change' ? (0.72 + 0.28 * clamp((f - 36) / 18)) : 1)
  const leap = bp ? bp.leap : (swing && a?.kind === 'leap' && e.offset > 4 ? clamp(e.offset / 48) : 0)
  const flurry = swing && a?.kind === 'flurry'
  const lift = walk ? sin(step) : 0
  const flex = prep - cut
  const sway = sin(ct * 0.082)
  const wind = sin(ct * 0.105) * 2.2 + clamp((e.gust || 0) * 0.16, -3, 3)

  const rumpU = bp ? bp.rumpU : (-20 - leap * 6)
  const rumpV = bp ? bp.rumpV : (42 - (kneel ? 18 : 0) + abs(lift) * 3.5 + leap * 5)
  const chestU = bp ? bp.chestU : (14 + cut * 16 - 9 * flex + sway * 1.5 + leap * 8 - (hurt ? 4 : 0))
  const chestV = bp ? bp.chestV : (73 + sin(ct * 0.072) * 2 + abs(lift) * 3.5 + flex * 11 + howl * 18 - cut * 11 - (kneel ? 32 : 0) + leap * 4)
  const headU = bp ? bp.headU : (chestU + 19 + cut * 6 - howl * 3 + leap * 4)
  const headV = bp ? bp.headV : (chestV + 8 + howl * 19 + flex * 7 - (kneel ? 9 : 0) + leap * 2)
  const tailSway = sin(ct * 0.12 + e.home) * 4.5 + wind * 0.8
  const swW = sin(ct * 0.1) * 3.8 + wind * 0.7
  const stSw = sin(ct * 0.115) * 3.2 + wind * 0.8
  const bFlut = wind * 1.2 + sin(ct * 0.13) * 2.0
  const headPitch = round((bp ? -bp.headPitch : (howl * 0.38 - cut * 0.18 + prep * 0.14 + sway * 0.04 - (kneel ? 0.25 : 0))) * 32) / 32
  const jawAng = -(bp ? bp.jawOpen : (0.12 + howl * 0.44 + prep * 0.2 + cut * 0.24 + (flurry ? 0.18 : 0)))
  let fwU = bp ? bp.farU : (chestU + 25 + cut * 12 + leap * 10)
  let fwV = bp ? bp.farV : (kneel ? 11 : 21 + flex * 48)
  if (!bp && flurry) { fwU += sin(f * 0.64) * -20; fwV += 12 + cos(f * 0.64) * 14 }
  let nwU = bp ? bp.nearU : (chestU + 22 + cut * 28 + flex * 10 + leap * 8)
  let nwV = bp ? bp.nearV : (kneel ? 11 : 19 + flex * 54 + cut * 12)
  if (!bp && flurry) { nwU += sin(f * 0.64) * 20; nwV += 12 + cos(f * 0.64) * 14 }
  const fBackU = bp ? bp.backX : (18 - lift * 15 - leap * 12)
  const fFrontU = bp ? bp.frontX : (-10 + lift * 15 - leap * 12)
  const fBackV = bp ? bp.backY : ((walk ? max(0, -cos(step) * 7.5) : 0) + 4.5)
  const fFrontV = bp ? bp.frontY : ((walk ? max(0, cos(step) * 7.5) : 0) + 4.5)

  TMP_SIG[0] = lightDir ? round(lightDir[0] * 20) : -12
  TMP_SIG[1] = lightDir ? round(lightDir[1] * 20) : -16
  TMP_SIG[2] = e.d
  TMP_SIG[3] = round(grow * 32)
  TMP_SIG[4] = round(rumpU * 2); TMP_SIG[5] = round(rumpV * 2)
  TMP_SIG[6] = round(chestU * 2); TMP_SIG[7] = round(chestV * 2)
  TMP_SIG[8] = round(headU * 2); TMP_SIG[9] = round(headV * 2)
  TMP_SIG[10] = round(fwU * 2); TMP_SIG[11] = round(fwV * 2)
  TMP_SIG[12] = round(nwU * 2); TMP_SIG[13] = round(nwV * 2)
  TMP_SIG[14] = round(fBackU * 2); TMP_SIG[15] = round(fFrontU * 2)
  TMP_SIG[16] = round(fBackV * 2); TMP_SIG[17] = round(fFrontV * 2)
  TMP_SIG[18] = round(headPitch * 32); TMP_SIG[19] = round(jawAng * 20)
  TMP_SIG[20] = round(prep * 10); TMP_SIG[21] = round(cut * 10)
  TMP_SIG[22] = round(tailSway * 2); TMP_SIG[23] = round(swW * 2)
  TMP_SIG[24] = round(stSw * 2); TMP_SIG[25] = round(bFlut * 2); TMP_SIG[26] = round(wind * 2)

  if (cache.valid && sigMatches(cache.sig, 27)) {
    drawFig(r, fig, alt, round(e.x), round(e.y - e.offset), 0.376, e.flash > 0, false)
    return
  }

  applyLight(fig, lightDir)
  fig.begin({ turn: e.d, sx: grow, sy: grow })
  const shape = poly.bind(null, fig)
  const line = (part, ax, ay, bx, by, w = 0.7, end = w) => fig.capsule(ax, ay, bx, by, w * grow, end * grow, part)
  const dot = (part, x, y, w, h = w) => fig.ellipse(x, y, w, h, part)

  // 1. BUSHY CURVED WOLF TAIL & SHREDDED WEIGHTED CASSOCK STREAMERS!
  curvedMuscle(fig, [
    [rumpU - 3, rumpV + 3, 4.8, 4.2],
    [rumpU - 16, rumpV + 10 + tailSway * 0.45, 5.4, 4.4],
    [rumpU - 28, rumpV + 8 + tailSway * 0.85, 3.6, 2.8],
    [rumpU - 37, rumpV + 2 + tailSway, 1.0, 0.8]
  ], P.fur, P.furLit, P.furFar, 3)
  furLock(fig, rumpU - 18, rumpV + 9 + tailSway * 0.5, 2.65, 13, 3.8, -0.35, P.fur, P.furLit, P.furFar)
  // Shredded dark cassock & crimson lining drapes billowing behind shoulders.
  clothDrape(fig,
    [[chestU - 12, chestV + 4], [rumpU - 4, rumpV + 8]],
    [[chestU - 42 + wind, chestV - 14], [chestU - 30 + wind * 0.7, chestV - 20], [rumpU - 14, rumpV - 8]],
    { base: P.cassockFar, dark: P.ink, lit: P.lining }, 2, 2.5
  )

  // 2. ANATOMICAL DIGITIGRADE WOLF HIND LEGS (READABLE FAR LEG + MODELLED DARK-FURRED NEAR THIGH!).
  for (const s of [-1, 1]) {
    const far = s < 0
    // Spread far leg clearly forward-of-stance so BOTH digitigrade legs read unmistakably in idle & walk!
    const hipU = rumpU + (far ? 10.5 : -4.5)
    const footU = rumpU + (far ? fBackU : fFrontU)
    const footV = far ? fBackV : fFrontV
    const kneeU = hipU + 14.5 + (footU - hipU) * 0.42, kneeV = rumpV * 0.68
    const hockU = footU - 7.5, hockV = footV + 15.5
    if (far) {
      // Clearly shaded far hind leg (cool dark grey-fur + distinct lit front shin ridge + clawed paw!).
      limbSegment(fig, hipU, rumpV, kneeU, kneeV, PROF_WOLF_HAUNCH, P.furFar, P.hideFar)
      limbSegment(fig, kneeU, kneeV, hockU, hockV, PROF_WOLF_SHIN, P.furFar, P.hideFar)
      limbSegment(fig, hockU, hockV, footU, footV, PROF_WOLF_META, P.hideFar)
      dot(P.hideFar, footU + 2, footV - 1, 5.4, 3.2)
      for (let c = 0; c < 3; c++) {
        curvedMuscle(fig, [
          [footU + 3 + c * 1.4, footV - 0.5 - c * 0.7, 1.35, 1.1],
          [footU + 9.5 + c * 1.4, footV - 3.6 - c * 0.3, 0.45, 0.4]
        ], P.boneFar, 0, 0, 2)
      }
    } else {
      // Richly modelled muscular dark-furred near haunch/thigh (ZERO unmodelled flat red slab!).
      limbSegment(fig, hipU, rumpV, kneeU, kneeV, PROF_WOLF_HAUNCH, P.fur, P.hide, P.furFar)
      // Sculpted curved quadriceps highlight plane & taut dark hamstring shadow.
      splineRibbon(fig, [
        [hipU + 3, rumpV + 3, 4.2, 3.2],
        [hipU * 0.4 + kneeU * 0.6 + 3, rumpV * 0.4 + kneeV * 0.6 + 2, 3.8, 2.8],
        [kneeU + 1.5, kneeV + 1, 2.2, 1.8]
      ], P.hideLit, 3)
      // Subtle scarred crimson claw tear across outer thigh (accent, NOT flooding the whole thigh!).
      splineRibbon(fig, [
        [hipU + 2, rumpV - 1, 1.4, 1.2],
        [hipU + 7, rumpV - 6, 1.1, 0.9]
      ], P.sinew, 2)
      limbSegment(fig, kneeU, kneeV, hockU, hockV, PROF_WOLF_SHIN, P.fur, P.hide, P.furFar)
      furLock(fig, kneeU - 3, kneeV - 2, -2.1, 12, 3.5, 0.25, P.fur, P.furLit, P.furFar)
      limbSegment(fig, hockU, hockV, footU, footV, PROF_WOLF_META, P.hide, P.hideLit)
      // Strong arched 3-toed clawed hind wolf paw grounded solidly on the cobbles!
      dot(P.hide, footU + 2, footV - 1, 5.8, 3.4)
      for (let c = 0; c < 3; c++) {
        curvedMuscle(fig, [
          [footU + 3.2 + c * 1.5, footV - 0.3 - c * 0.7, 1.5, 1.2],
          [footU + 7.0 + c * 1.5, footV - 1.5 - c * 0.5, 1.1, 0.9],
          [footU + 10.2 + c * 1.5, footV - 3.8 - c * 0.3, 0.45, 0.4]
        ], P.bone, P.ivory, 0, 2)
      }
    }
  }

  // 3. THICK MUSCULAR FAR FOREARM & STRONG CLAWED PAW (NO sparse stick forearm!).
  fig.limb(chestU + 8, chestV - 2, fwU, fwV, 27, 26, -1, 5.5, 4.2, 3.2, P.furFar)
  limbSegment(fig, chestU + 8, chestV - 2, fig.joint.ju, fig.joint.jv, PROF_WOLF_FARU, P.furFar, P.hideFar)
  limbSegment(fig, fig.joint.ju, fig.joint.jv, fig.joint.eu, fig.joint.ev, PROF_WOLF_FARF, P.hideFar)
  const fwu = fig.joint.eu, fwv = fig.joint.ev
  splineRibbon(fig, [
    [fig.joint.ju * 0.32 + fwu * 0.68, fig.joint.jv * 0.32 + fwv * 0.68, 4.8, 4.4],
    [fwu, fwv, 4.3, 3.9]
  ], P.stoleShade, 2)
  dot(P.hideFar, fwu + 2, fwv, 5.6, 4.6)
  for (let j = 0; j < 3; j++) {
    const a0 = -0.18 - j * 0.32
    const mu = fwu + cos(a0) * 6.8, mv = fwv + sin(a0) * 6.8
    splineRibbon(fig, [[fwu + 1, fwv, 2.2, 1.9], [mu, mv, 1.5, 1.3]], P.hideFar, 2)
    splineRibbon(fig, [[mu, mv, 1.5, 1.3], [mu + cos(a0 - 0.44) * 8.5, mv + sin(a0 - 0.44) * 8.5, 0.45, 0.4]], P.boneFar, 2)
  }

  // 4. EXPLOSIVE HUNCHED WOLF TORSO, VISIBLE CURVED RIBCAGE & LAYERED CURVED MANE CLUMPS!
  // Deep arched barrel thorax curving steeply into a gaunt predator waist!
  curvedMuscle(fig, [
    [rumpU, rumpV + 3, 12.2, 11.4],
    [(rumpU + chestU) * 0.5 - 2, (rumpV + chestV) * 0.5 + 3, 13.8, 12.2],
    [chestU - 1, chestV, 20.5, 19.0],
    [chestU + 11, chestV + 6, 15.2, 14.0],
    [headU - 5, headV - 1, 9.8, 8.8]
  ], P.fur, P.furLit, P.furFar, 4)
  // Muscular sculpted pectoral chest & gaunt flank hollow framing the visible curved ribcage!
  dot(P.hide, chestU + 6, chestV - 3, 15.5, 17.5)
  dot(P.hideLit, chestU + 9, chestV + 1, 9.5, 10.5)
  // Recessed dark flank hollow under the arched ribcage.
  splineRibbon(fig, [
    [rumpU + 8, rumpV + 4, 6.2, 5.5],
    [chestU - 1, chestV - 13, 8.5, 7.2],
    [chestU + 9, chestV - 14, 6.2, 5.5]
  ], P.furFar, 3)
  // 5 Anatomically curved, wrapped wolf ribs across the dark ribcage!
  for (let i = 0; i < 5; i++) {
    const rx2 = rumpU + 12 + i * 4.4, ry2 = chestV - 9 - i * 1.1
    splineRibbon(fig, [
      [rx2 + 1.5, ry2 + 6.5, 1.4, 1.2],
      [rx2 - 0.5, ry2 + 0.5, 1.35, 1.1],
      [rx2 - 3.2, ry2 - 5.2, 0.85, 0.7]
    ], P.bone, 3)
    line(P.ink, rx2 + 2.2, ry2 + 5.5, rx2 - 1.4, ry2 - 4.8, 0.75)
  }

  // Weighted tattered dark cassock & crimson lining shreds clinging around his gaunt waist.
  clothDrape(fig,
    [[rumpU - 7, rumpV + 1], [rumpU + 9, rumpV - 2]],
    [[rumpU - 14 + swW, rumpV - 23], [rumpU - 2 + swW * 0.8, rumpV - 15], [rumpU + 9 + swW * 0.5, rumpV - 20]],
    { base: P.cassock, dark: P.ink, lit: P.lining }, 2, 2.5
  )

  // SIGNATURE VALEN CONTINUITY: WEIGHTED TORN SPLIT IVORY STOLE + BROKEN SUN MEDALLION!
  // Front torn half draping organically down his muscular chest beside the medallion!
  splineRibbon(fig, [
    [chestU + 11, chestV + 9, 3.1, 2.8],
    [chestU + 13.5, chestV - 4, 3.0, 2.6],
    [chestU + 12.2 + stSw * 0.4, chestV - 17, 2.6, 2.2],
    [chestU + 9.5 + stSw * 0.75, chestV - 29, 1.5, 1.2]
  ], P.stole, 4)
  splineRibbon(fig, [
    [chestU + 9.5, chestV + 8, 1.3, 1.0],
    [chestU + 11.4, chestV - 5, 1.2, 1.0],
    [chestU + 9.6 + stSw * 0.5, chestV - 22, 1.0, 0.8]
  ], P.stoleShade, 3)
  line(P.lining, chestU + 8.5 + stSw * 0.6, chestV - 24, chestU + 11.5 + stSw * 0.7, chestV - 27, 1.3)

  // Rear torn half of Valen's ecclesiastical stole fluttering freely BEHIND his hunched shoulder as weighted frayed cloth (NEVER lying flat like a pale spine-stick!).
  clothDrape(fig,
    [[chestU - 10, chestV + 10], [chestU - 24 + stSw * 0.5, chestV + 6 + stSw * 0.3], [chestU - 36 + stSw * 0.9, chestV - 3 + stSw * 0.5]],
    [[chestU - 12, chestV + 3], [chestU - 27 + stSw * 0.6, chestV - 2 + stSw * 0.4], [chestU - 40 + stSw * 1.1, chestV - 12 + stSw * 0.6]],
    { base: P.stoleShade, dark: P.cassock, lit: P.stole, trim: P.lining }, 2, 1.8
  )

  // Snapped leather baldric crossing his muscular chest (Broken Sun Medallion stamped via finishSculpt!).
  splineRibbon(fig, [
    [chestU + 15, chestV + 8, 2.2, 2.0],
    [chestU + 4, chestV + 1, 2.4, 2.1],
    [chestU - 9, chestV - 7, 2.0, 1.8]
  ], P.strap, 3)

  // LUSH OVERLAPPING CURVED LUPINE MANE CLUMPS (broad dark charcoal-to-ash fur cascading smoothly over hunched shoulders — ZERO pale sticks!).
  for (let i = 0; i < 7; i++) {
    const q = i / 6
    const u = chestU + 10 - (chestU - rumpU + 14) * q
    const v = chestV + 17 - (chestV - rumpV + 9) * q + sin(q * PI) * 9
    const ang = PI * (1.02 + q * 0.22) + sin(i * 1.8) * 0.06
    const len = 17 + (i < 3 ? 6 : 0) + (i % 2) * 3
    furLock(fig, u, v, ang, len, 9.4 - q * 2.0, 0.28, P.fur, P.furLit, P.furFar)
  }
  // Layered shoulder-ruff clumps flowing organically down over the deltoid & scapulae!
  for (let i = 0; i < 5; i++) {
    const q = i / 4
    const u = chestU + 4 - i * 5.2
    const v = chestV + 11 - i * 2.4 + sin(q * PI) * 3.5
    furLock(fig, u, v, PI * (1.10 + q * 0.16), 14 + (i % 2) * 3, 7.2 - q * 1.2, 0.25, P.fur, P.furLit, P.furFar)
  }

  // Curved streaming bloodstained blindfold tails trailing cleanly behind the swept wolf ears!
  splineRibbon(fig, [
    [headU - 8, headV + 8, 1.9, 1.7],
    [headU - 19, headV + 11 + bFlut * 0.45, 1.6, 1.4],
    [headU - 31, headV + 9 + bFlut, 0.85, 0.7]
  ], P.stole, 4)
  splineRibbon(fig, [
    [headU - 9, headV + 6, 1.4, 1.2],
    [headU - 20, headV + 6 + bFlut * 0.65, 1.1, 0.95],
    [headU - 28, headV + 3 + bFlut * 1.1, 0.6, 0.5]
  ], P.stoleShade, 3)

  // Stretched wet crimson oral cavity & jaw sinew bridging upper skull and hinged mobile wolf mandible!
  const hAx = round(headU - 4), hAy = round(headV + 2)
  const jawGap = abs(jawAng) * 22
  shape(P.ink, hAx - 1, hAy + 1, hAx + 22, hAy - 1, hAx + 19, hAy - 5 - jawGap, hAx - 4, hAy - 7)
  shape(P.lining, hAx + 1, hAy, hAx + 16, hAy - 1.8, hAx + 14, hAy - 4 - jawGap * 0.85, hAx - 1, hAy - 5.5)
  line(P.sinew, hAx + 6, hAy - 0.5, hAx + 5.5, hAy - 3.5 - jawGap * 0.75, 1.5, 0.9)

  // 5. MASSIVE CURVED NEAR CLAW-ARM (rich dark wolf-furred musculature, bent pauldron shard, bloodied bandages & strong dark paw!).
  fig.limb(chestU - 6, chestV - 1, nwU, nwV, 28, 27, -1, 7.2, 5.2, 4.0, P.fur)
  const { ju: elU, jv: elV, eu: wrU, ev: wrV } = fig.joint
  // Deep charcoal wolf-furred deltoid, bicep & bulging forearm (ZERO flat bright tan pillar!).
  limbSegment(fig, chestU - 6, chestV - 1, elU, elV, PROF_WOLF_UARM, P.fur, P.furLit, P.furFar)
  limbSegment(fig, elU, elV, wrU, wrV, PROF_WOLF_FARM, P.fur, P.hide, P.furFar)
  // Curved elbow fur clumps trailing organically from olecranon!
  for (let j = 0; j < 3; j++) {
    furLock(fig, elU - 5, elV + 5 - j * 3.5, PI * 1.1 + j * 0.1, 13 + (j % 2) * 4, 4.2, 0.26, P.fur, P.furLit, P.furFar)
  }
  // Bent steel remnant of Valen's cathedral pauldron clinging to his mutated shoulder!
  splineRibbon(fig, [
    [chestU - 13, chestV + 4, 3.6, 3.2],
    [chestU - 6, chestV + 9, 4.2, 3.6],
    [chestU + 2, chestV + 6, 3.2, 2.8]
  ], P.iron, 3)
  splineRibbon(fig, [[chestU - 10, chestV + 8.5, 1.4, 0.7], [chestU, chestV + 7.8, 1.1, 0.6]], P.plate, 2)
  line(P.brass, chestU - 12, chestV + 3.0, chestU + 1.5, chestV + 2.8, 0.85)
  // Bursting wrinkled ecclesiastical ivory wrist bandages + dangling curved linen strip!
  const bStartU = elU * 0.30 + wrU * 0.70, bStartV = elV * 0.30 + wrV * 0.70
  splineRibbon(fig, [[bStartU, bStartV, 5.8, 5.4], [wrU, wrV, 5.3, 4.8]], P.stole, 2)
  line(P.ink, (bStartU + wrU) * 0.5 - 2.5, (bStartV + wrV) * 0.5 + 3.5, (bStartU + wrU) * 0.5 + 2.5, (bStartV + wrV) * 0.5 - 3.5, 0.72)
  line(P.lining, wrU - 2, wrV + 1.5, wrU + 1.5, wrV - 2, 1.4, 0.9)
  splineRibbon(fig, [
    [bStartU, bStartV - 3, 2.2, 1.8],
    [bStartU - 2 + wind * 0.6, bStartV - 11, 1.7, 1.4],
    [bStartU - 5 + wind, bStartV - 19, 0.75, 0.6]
  ], P.stole, 3)

  // Strong sculpted dark-furred clawed wolf paw (broad metacarpal paw pad + 4 curved articulated toes & hooked ivory talons!).
  dot(P.fur, wrU + 3.0, wrV, 6.8, 5.6)
  dot(P.hide, wrU + 4.0, wrV + 0.8, 4.2, 3.4)
  const sp = 0.26 + prep * 0.18 + cut * 0.12
  for (let j = 0; j < 4; j++) {
    const bu = wrU + 4.5 - j * 1.5, bv = wrV + 3.8 - j * 2.5
    const a1 = 0.18 - j * sp
    const mu = bu + cos(a1) * 7.2, mv = bv + sin(a1) * 7.2
    const a2 = a1 - 0.36 - cut * 0.14, a3 = a2 - 0.42
    const c2u = mu + cos(a2) * 5.2, c2v = mv + sin(a2) * 5.2
    const tu = c2u + cos(a3) * 4.8, tv = c2v + sin(a3) * 4.8
    splineRibbon(fig, [[bu, bv, 2.5, 2.2], [mu, mv, 1.9, 1.7]], P.fur, 2)
    curvedMuscle(fig, [[mu, mv, 1.8, 1.6], [c2u, c2v, 1.25, 1.05], [tu, tv, 0.48, 0.4]], P.bone, P.ivory, 0, 2)
  }
  curvedMuscle(fig, [[wrU + 1.5, wrV + 4.5, 2.0, 1.7], [wrU + 7.5, wrV + 9.0, 0.55, 0.45]], P.bone, P.ivory, 0, 2)

  // 6. POST-CLASSIFY ROW-SCULPTED LUPINE CRANIUM, HINGED JAW, MEDALLION & TONAL POLISH!
  finishSculpt(fig, () => {
    const kGold = fig.info.key0[P.gold]
    const kBrass = fig.info.key0[P.brass] + 2
    const kIvory = fig.info.key0[P.ivory]
    const kFurBounce = fig.info.key0[P.fur] + 2
    // Gold thorn embroidery stitches on the torn front half of Valen's ivory stole!
    for (let i = 0; i < 3; i++) {
      const q = 0.25 + i * 0.24
      const tx = chestU + 12.2 + stSw * 0.4 * q, ty = chestV + 4 - 28 * q
      paintRun(fig, tx - 1.3, ty + 1.0, tx + 1.2, ty - 0.9, kBrass)
      paintCluster(fig, tx, ty, kGold, 2, 1)
    }
    paintRun(fig, chestU + 13.5, chestV + 4, chestU + 11.5 + stSw * 0.6, chestV - 24, kIvory)
    // Identical Broken Sun Medallion canted on his massive furred chest!
    paintMask(fig, MASK_SUN_MEDALLION, tmap, chestU + 9.2, chestV + 3.0, -0.18, 1, false)
    // Expressive row-sculpted hinged wolf lower jaw + full lupine cranium (sloping stop, dog nose, fangs!).
    paintMask(fig, MASK_WOLF_JAW, tmap, hAx + 3, hAy - 2.5, headPitch + jawAng, grow, true)
    paintMask(fig, MASK_WOLF_HEAD, tmap, hAx + 1, hAy + 4.5, headPitch, grow, true)
    // Subtle reflected bounce rim on shadow-side haunch & hunched fur back.
    addBounceRim(fig, [P.fur, P.furFar, P.hide], kFurBounce, 3)
  })

  sigStore(cache.sig, 27)
  cache.valid = true
  drawFig(r, fig, alt, round(e.x), round(e.y - e.offset), 0.376, e.flash > 0, false)
}

// =================================================================================================
// 7. BOSS 3 — ARCHBISHOP MALAKOR, THE WEEPING SERAPH (Spanish Baroque Levitating Prelate, ~118px!)
// Towering gilded iron thorny mitre, hollow weeping gold mask with crimson tears, concentric
// thorny brass halo, weighted crimson-and-ivory liturgical robes, swinging blazing censer-flail,
// reliquary crosier lance, and Phase II unfurled skeletal-and-crimson Seraph Wings!
// =================================================================================================
const MALAKOR_FIG = (() => {
  const fig = createFigure({
    size: [248, 196], root: [124, 178], march: 32, maxRects: 7400, outline: INK, selout: true, light: [-0.58, -0.82],
    parts: {
      shadow:    { ramp: R_COAT, dim: 1, seam: false },
      robeFar:   { ramp: R_COAT, base: 1, seam: false },
      robe:      { ramp: R_COAT, base: 2, seam: false },
      robeLit:   { ramp: R_COAT, base: 3, seam: false },
      crimson:   { ramp: R_WINE, base: 2, seam: false },
      crimLit:   { ramp: R_WINE, base: 4, seam: false },
      stole:     { ramp: R_BONE, base: 3, seam: false },
      stoleShade:{ ramp: R_BONE, dim: 1, seam: false },
      iron:      { ramp: R_STEEL, base: 2, finish: 'metal', seam: false },
      plate:     { ramp: R_STEEL, base: 4, finish: 'metal', seam: false },
      brass:     { ramp: R_BRASS, base: 3, finish: 'gloss', seam: false },
      gold:      { ramp: [R_BRASS[4]], flat: true },
      goldHi:    { ramp: [R_BRASS[5]], flat: true },
      bone:      { ramp: R_BONE, base: 3, seam: false },
      boneFar:   { ramp: R_BONE, dim: 1, seam: false },
      ivory:     { ramp: [R_BONE[5]], flat: true },
      tear:      { ramp: [0xe01830], flat: true },
      ember:     { ramp: [0xff681e], flat: true },
      molten:    { ramp: [0xffd066], flat: true },
      ink:       { ramp: [INK], flat: true },
    }
  })
  return { fig, alt: makeAltPalettes(fig), cache: makeSingletonCache() }
})()

const MALAKOR_CENSER = [0, 0]

function drawMalakor(r, e, t, lightDir) {
  const { fig, alt, cache } = MALAKOR_FIG
  const P = fig.part
  const bp = e.pose
  const ct = bp ? bp.time : t
  const hover = bp ? bp.hover : 16 + sin(ct * 0.065) * 3.5
  const lean = bp ? bp.lean : 2
  const flailU = bp ? bp.flailU : 18, flailV = bp ? bp.flailV : 46
  const staffU = bp ? bp.staffU : -12, staffV = bp ? bp.staffV : 48
  const staffAng = bp ? bp.staffAng : 1.35
  const headPitch = bp ? bp.headPitch : 0
  const wingSpread = bp ? bp.wingSpread : (e.phase === 2 ? 0.85 : 0)
  const haloSpin = bp ? bp.haloSpin : ct * 0.03
  const phase2 = e.phase === 2 || (bp && bp.ascent > 0.25)
  const wind = sin(ct * 0.09) * 2.0 + clamp((e.gust || 0) * 0.14, -2.5, 2.5)
  const sway = sin(ct * 0.085) * 3.5 + wind
  const cenSwing = sin(ct * 0.14) * 8 + (e.act === 'swing' ? 16 : 0)

  TMP_SIG[0] = lightDir ? round(lightDir[0] * 20) : -12
  TMP_SIG[1] = lightDir ? round(lightDir[1] * 20) : -16
  TMP_SIG[2] = e.d
  TMP_SIG[3] = (phase2 ? 1 : 0) | (e.act === 'swing' ? 2 : 0)
  TMP_SIG[4] = round(hover * 2); TMP_SIG[5] = round(lean * 2)
  TMP_SIG[6] = round(flailU * 2); TMP_SIG[7] = round(flailV * 2)
  TMP_SIG[8] = round(staffU * 2); TMP_SIG[9] = round(staffV * 2)
  TMP_SIG[10] = round(staffAng * 20); TMP_SIG[11] = round(headPitch * 32)
  TMP_SIG[12] = round(wingSpread * 20); TMP_SIG[13] = round(haloSpin * 16)
  TMP_SIG[14] = round(wind * 2); TMP_SIG[15] = round(sway * 2); TMP_SIG[16] = round(cenSwing * 2)
  TMP_SIG[17] = wingSpread > 0.05 ? round(sin(ct * 0.11) * 4) : 0
  TMP_SIG[18] = wingSpread > 0.05 ? round(cos(ct * 0.11) * 4) : 0

  const rx = round(e.x), ry = round(e.y - e.offset)
  if (cache.valid && sigMatches(cache.sig, 19)) {
    MALAKOR_CENSER[0] = rx + cache.a0
    MALAKOR_CENSER[1] = ry + cache.a1
    e.censer = MALAKOR_CENSER
    drawFig(r, fig, alt, rx, ry, 0.376, e.flash > 0, false)
    return
  }

  const hipV = hover + 28
  const shV = hover + 58
  const hip = lean * 0.42
  const shU = lean
  const headU = shU + 1.5, headV = shV + 13

  applyLight(fig, lightDir)
  fig.begin({ turn: e.d })
  const shape = poly.bind(null, fig)
  const line = (part, ax, ay, bx, by, w = 0.7, end = w) => fig.capsule(ax, ay, bx, by, w, end, part)
  const dot = (part, x, y, w, h = w) => fig.ellipse(x, y, w, h, part)

  // 1. PHASE 2 TATTERED SKELETAL SERAPH WINGS (sweeping curved bone pinions + trailing crimson liturgical ribbons!)
  if (wingSpread > 0.05) {
    const ws = wingSpread
    for (const side of [-1, 1]) {
      const far = side > 0
      const pBone = far ? P.boneFar : P.bone
      const pCloth = far ? P.robeFar : P.crimson
      const pTrim = far ? P.brass : P.gold
      const wx0 = shU + side * 6, wy0 = shV - 2
      const wx1 = wx0 + side * (28 * ws), wy1 = wy0 + 26 * ws + sin(ct * 0.11 + side) * 4
      const wx2 = wx1 + side * (36 * ws), wy2 = wy1 + 14 * ws + cos(ct * 0.11) * 5
      // Sweeping skeletal wing spine
      curvedMuscle(fig, [
        [wx0, wy0, 3.2, 2.8],
        [wx1, wy1, 2.4, 2.0],
        [wx2, wy2, 1.0, 0.85]
      ], pBone, P.ivory, 0, 3)
      // 4 Long hanging crimson-and-bone feathered seraph pinions per wing
      for (let i = 0; i < 4; i++) {
        const q = (i + 1) / 4
        const px = wx0 + (wx2 - wx0) * q, py = wy0 + (wy2 - wy0) * q
        const drop = (24 + i * 7) * ws
        const flut = sin(ct * 0.12 + i * 1.4) * 3.5 + wind * 0.8
        clothDrape(fig,
          [[px - 3, py], [px + 3, py]],
          [[px - 5 + flut, py - drop], [px + 2 + flut * 0.8, py - drop * 0.82]],
          { base: pCloth, dark: P.shadow, lit: P.crimLit, trim: pTrim }, 1, 1.5
        )
        line(pBone, px, py, px - 2 + flut * 0.5, py - drop * 0.72, 0.9, 0.4)
      }
    }
  }

  // 2. ORNATE CONCENTRIC THORNY CATHEDRAL SERAPH HALO (rotates behind the towering mitre!)
  const hCx = headU - 2, hCy = headV + 10
  for (let i = 0; i < 16; i++) {
    const a0 = haloSpin + i * PI / 8, a1 = haloSpin + (i + 1) * PI / 8
    const rOuter = phase2 ? 27 : 22, rInner = phase2 ? 18 : 15
    line(phase2 ? P.molten : P.brass, hCx + cos(a0) * rOuter, hCy + sin(a0) * rOuter, hCx + cos(a1) * rOuter, hCy + sin(a1) * rOuter, 1.1)
    line(P.iron, hCx + cos(a0) * rInner, hCy + sin(a0) * rInner, hCx + cos(a1) * rInner, hCy + sin(a1) * rInner, 0.9)
    if (i % 2 === 0) {
      const spLen = i % 4 === 0 ? (phase2 ? 12 : 8) : 5
      line(phase2 ? P.ember : P.gold, hCx + cos(a0) * rOuter, hCy + sin(a0) * rOuter, hCx + cos(a0) * (rOuter + spLen), hCy + sin(a0) * (rOuter + spLen), 0.95, 0.35)
    }
  }

  // 3. FAR CROSIER ARM & RELIQUARY LANCE STAFF
  const shFarU = shU - 5, shFarV = shV - 3
  fig.limb(shFarU, shFarV, staffU, staffV, 16, 15, -1, 3.0, 2.3, 1.8, P.robeFar)
  const { eu: stU, ev: stV } = fig.joint
  const ca = cos(staffAng), sa = sin(staffAng)
  // Tall gilded ecclesiastical crosier lance (butt to cross-head spear point!)
  line(P.iron, stU - ca * 22, stV - sa * 22, stU + ca * 44, stV + sa * 44, 1.4, 1.2)
  line(P.brass, stU + ca * 24, stV + sa * 24, stU + ca * 42, stV + sa * 42, 1.7, 1.3)
  // Ornate crescent reliquary spearhead at the crosier tip
  const tipX = stU + ca * 46, tipY = stV + sa * 46
  const nx = -sa, ny = ca
  shape(P.gold, tipX + ca * 10, tipY + sa * 10, tipX - ca * 6 + nx * 6, tipY - sa * 6 + ny * 6, tipX - ca * 2, tipY - sa * 2, tipX - ca * 6 - nx * 6, tipY - sa * 6 - ny * 6)
  dot(phase2 ? P.ember : P.tear, tipX - ca * 2, tipY - sa * 2, 2.2)

  // 4. WEIGHTED BAROQUE LITURGICAL ROBES, CRIMSON CHASUBLE & SPLIT IVORY STOLE (floating ragged hem!)
  const hemY = max(2, hover - 4)
  clothDrape(fig,
    [[shU - 12, shV + 1], [hip - 9, hipV + 2], [hip + 11, hipV + 2]],
    [[hip - 22 + sway, hemY + 2], [hip - 8 + sway * 0.6, hemY], [hip + 8 + sway * 0.4, hemY + 1], [hip + 18 + sway * 0.2, hemY + 5]],
    { base: P.robe, dark: P.shadow, lit: P.robeLit, trim: P.brass }, 4, 2.2
  )
  // Layered deep crimson liturgical chasuble over the slate robes
  clothDrape(fig,
    [[shU - 10, shV + 2], [shU + 10, shV + 2]],
    [[hip - 14 + sway * 0.7, hemY + 9], [hip + sway * 0.4, hemY + 5], [hip + 13 + sway * 0.3, hemY + 10]],
    { base: P.crimson, dark: P.shadow, lit: P.crimLit, trim: P.gold }, 3, 1.8
  )
  // Tall aristocratic thoracic cuirass & ornate jeweled pectoral cross
  splineRibbon(fig, [
    [shU, shV + 3, 10.5, 9.5],
    [shU * 0.6 + hip * 0.4, (shV + hipV) * 0.5, 8.2, 7.6],
    [hip, hipV, 7.6, 7.2]
  ], P.crimson, 3)
  // Split ivory embroidered papal stole hanging cleanly down the center
  for (const s of [-1, 1]) {
    splineRibbon(fig, [
      [shU + s * 4.5, shV + 2, 2.1, 2.0],
      [hip + s * 5.2 + sway * 0.2, hipV - 4, 2.3, 2.1],
      [hip + s * 6.5 + sway * 0.45, hemY + 11, 2.5, 2.3]
    ], P.stole, 3)
    line(P.gold, shU + s * 4.5, shV - 1, hip + s * 6.2 + sway * 0.4, hemY + 12, 0.55)
  }
  // Ornate gilded shoulder-mantle (mozzetta) & thorn collar
  splineRibbon(fig, [
    [shU - 14, shV - 2, 3.6, 3.2],
    [shU, shV + 5, 4.4, 3.8],
    [shU + 13, shV - 2, 3.4, 3.0]
  ], P.iron, 3)
  line(P.gold, shU - 13, shV - 3, shU + 12, shV - 3, 0.9)
  // Glowing golden reliquary cross at sternum
  line(P.gold, shU + 1, shV - 2, shU + 1, shV - 16, 1.3)
  line(P.gold, shU - 4, shV - 6, shU + 6, shV - 6, 1.1)
  dot(phase2 ? P.molten : P.tear, shU + 1, shV - 6, 2.0)

  // 5. WEEPING GILDED DEATH-MASK & TOWERING BLASPHEMOUS THORNY GOLDEN MITRE!
  const hAx = round(headU), hAy = round(headV)
  const hrx = hAx * cos(headPitch) - hAy * sin(headPitch)
  const hry = hAy * cos(headPitch) + hAx * sin(headPitch)
  fig.reframe({ rot: e.d * headPitch })
  // Narrow aristocratic sculpted gold death-mask
  shape(P.brass, hrx - 5.5, hry + 4, hrx + 6.5, hry + 4, hrx + 7.5, hry - 4, hrx + 2, hry - 11, hrx - 4.5, hry - 7)
  shape(P.gold, hrx - 2, hry + 3, hrx + 5.5, hry + 3, hrx + 6.2, hry - 3, hrx + 1.8, hry - 9.5, hrx - 2.5, hry - 5)
  // Hollow dark weeping eye-slits + vertical arterial crimson tears streaming down the golden cheeks!
  dot(P.ink, hrx + 3.8, hry - 1.2, 2.1, 1.4)
  dot(P.ink, hrx - 1.2, hry - 1.0, 1.6, 1.2)
  line(P.tear, hrx + 3.8, hry - 2.2, hrx + 3.4, hry - 9.2, 0.72, 0.45)
  line(P.tear, hrx - 1.0, hry - 2.0, hrx - 1.6, hry - 7.8, 0.65, 0.4)
  if (phase2) { dot(P.molten, hrx + 3.8, hry - 1.2, 0.8); dot(P.molten, hrx - 1.2, hry - 1.0, 0.7) }
  // Towering Blasphemous-style Curved Thorny Papal Mitre / Iron Capirote (38px tall!)
  curvedMuscle(fig, [
    [hrx - 1, hry + 4, 7.8, 7.2],
    [hrx - 2, hry + 15, 6.4, 5.8],
    [hrx - 1, hry + 28, 3.8, 3.4],
    [hrx + 1, hry + 40, 1.0, 0.8]
  ], P.iron, P.plate, P.shadow, 4)
  // Gilded cathedral filigree band & crimson thorn spiral coiling up the tall mitre
  line(P.gold, hrx - 7.5, hry + 5.5, hrx + 6.8, hry + 5.5, 1.4)
  line(P.gold, hrx - 0.5, hry + 6, hrx + 0.8, hry + 38, 1.0, 0.5)
  for (let i = 0; i < 4; i++) {
    const ty = hry + 10 + i * 7.5, tw = 6.2 - i * 1.15
    line(P.crimson, hrx - tw, ty, hrx + tw, ty + 2.5, 0.95)
    line(P.gold, hrx + tw, ty + 2.5, hrx + tw + 3.2, ty + 4.2, 0.55)
    line(P.gold, hrx - tw, ty, hrx - tw - 3.0, ty + 1.8, 0.55)
  }
  dot(phase2 ? P.molten : P.tear, hrx + 0.6, hry + 14, 2.2, 2.6)
  fig.reframe({ rot: 0 })

  // 6. NEAR ARM & SWINGING BLAZING BRASS CATHEDRAL CENSER-FLAIL!
  const shNearU = shU + 6, shNearV = shV - 3
  fig.limb(shNearU, shNearV, flailU, flailV, 16, 15, -1, 3.2, 2.5, 1.9, P.crimson)
  const { ju: elU, jv: elV, eu: grU, ev: grV } = fig.joint
  // Draped ecclesiastical sleeve hanging below the forearm
  clothDrape(fig,
    [[shNearU, shNearV - 2], [elU, elV - 2]],
    [[shNearU - 4, shNearV - 16], [elU - 2, elV - 14]],
    { base: P.crimson, dark: P.shadow, trim: P.gold }, 1, 1.4
  )
  dot(P.plate, grU, grV, 2.3)
  // Multi-link iron chain & heavy ornate brass blazing thurible swinging from the fist!
  const cenU = grU + 10 + cenSwing * 0.75, cenV = grV - 18 + abs(cenSwing) * 0.35
  for (let i = 0; i <= 5; i++) {
    const q = i / 5, cx = grU + (cenU - grU) * q, cy = grV + (cenV - grV) * q - sin(q * PI) * 3
    dot(i % 2 ? P.gold : P.iron, cx, cy, 1.35)
  }
  // Ornate pierced brass thurible bowl + glowing molten incense core
  dot(P.brass, cenU, cenV, 6.2, 7.2)
  dot(P.gold, cenU + 1.5, cenV + 1.5, 3.6, 4.4)
  dot(P.ember, cenU, cenV - 0.5, 3.0, 2.4)
  dot(P.molten, cenU, cenV - 0.5, 1.6, 1.3)
  line(P.gold, cenU, cenV + 7, cenU, cenV + 12, 1.1, 0.5)
  line(P.brass, cenU - 6, cenV, cenU + 6, cenV, 1.0)

  finishSculpt(fig, () => {
    const kGold = fig.info.key0[P.gold]
    const kBounce = fig.info.key0[P.crimson] + 2
    addBounceRim(fig, [P.robe, P.crimson], kBounce, 3)
    paintCluster(fig, hrx + 0.5, hry + 40, kGold, 2, 1)
  })

  // Export live world position of the swinging blazing censer for dynamic firelight & smoke in stage.js
  fig.at(cenU, cenV + 2, PT)
  cache.a0 = PT[0]; cache.a1 = PT[1]
  sigStore(cache.sig, 19)
  cache.valid = true
  MALAKOR_CENSER[0] = rx + PT[0]
  MALAKOR_CENSER[1] = ry + PT[1]
  e.censer = MALAKOR_CENSER
  drawFig(r, fig, alt, rx, ry, 0.376, e.flash > 0, false)
}

export function human(r, e, t, portrait = false, ghost = false, lightDir = null) {
  if (e.type === 'hunter') return drawHunter(r, e, t, portrait, ghost, lightDir)
  if (e.type === 'troll') return drawTroll(r, e, t, lightDir)
  if (e.type === 'valen') return drawValen(r,e,t,lightDir)
  if (e.type === 'malakor') return drawMalakor(r, e, t, lightDir)
  return drawHuntsman(r,e,t,lightDir)
}

export function beast(r, e, t, lightDir = null) {
  if (e.type === 'dog') return drawDog(r, e, t, lightDir)
  if (e.type === 'valen') return drawValenBeast(r, e, t, lightDir)
  return drawCleric(r, e, t, lightDir)
}
