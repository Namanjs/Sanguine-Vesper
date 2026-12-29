// Hand-crafted Spanish Baroque 1:1 native pixel-art blueprint compiler & Scale2x RotSprite engine.
// Strict PixelCore Law 1: EVERY character head, portrait, armor piece, skull, ribcage, and trick/enemy
// weapon is authored at TRUE 1:1 art-pixel density (zero scale=2 upscaling, zero external bitmaps).
import { R_COAT, R_STEEL, R_LEATHER, R_BRASS, R_WINE, R_BONE, R_HIDE, R_FUR, R_SKIN } from '../world/city.js'
import { liveStyle } from '../../engine/gfx/batch.js'

const { cos, sin, round, floor, ceil, max, min } = Math

const STY_SPAN = liveStyle({ z: 0.35, occ: 0, emis: 0, outline: null, shade: 'flat' })
const STY_ESPAN = liveStyle({ z: 0.348, occ: 0, emis: 150, outline: null, shade: 'flat' })

export const INK = 0x07060c
const FLASH_OUT = 0x1a060e
const FLASH_FILL = 0xf6f0de

// Full Baroque chiaroscuro material glyphs (including dark shadow steps a/q/w/j so deferred lights
// illuminate cold iron, antique bronze, clotted blood, and aged bone without ever blowing out).
const RAMPS = [
  ['asSmMW', R_STEEL,   [1, 2, 3, 4, 5, 6]],
  ['cCdD',   R_COAT,    [1, 2, 3, 4]],
  ['lLuU',   R_LEATHER, [1, 2, 3, 4]],
  ['qgGYy',  R_BRASS,   [1, 2, 3, 4, 5]],
  ['wrRbB',  R_WINE,    [0, 1, 2, 3, 4]],
  ['joOiIP', R_BONE,    [0, 1, 2, 3, 4, 5]],
  ['hHfFV',  R_HIDE,    [1, 2, 3, 4, 5]],
  ['zZxX',   R_FUR,     [1, 2, 3, 4]],
  ['nNtT',   R_SKIN,    [1, 2, 3, 4]],
]

const CODE_TO_COL = new Int32Array(128)
const CODE_EMIS = new Uint8Array(128)
const CODE_GHOST = new Int32Array(128)

CODE_TO_COL['k'.charCodeAt(0)] = INK
CODE_GHOST['k'.charCodeAt(0)] = 0x16050c

// Arterial crimson ember & warm lantern-gold eye glint (emissive accents)
CODE_TO_COL['E'.charCodeAt(0)] = 0xff3224
CODE_EMIS['E'.charCodeAt(0)] = 155
CODE_GHOST['E'.charCodeAt(0)] = 0x991e31

CODE_TO_COL['e'.charCodeAt(0)] = 0xffe4a8
CODE_EMIS['e'.charCodeAt(0)] = 145
CODE_GHOST['e'.charCodeAt(0)] = 0x661325

for (const [chars, ramp, idxs] of RAMPS) {
  for (let i = 0; i < chars.length; i++) {
    const ch = chars.charCodeAt(i), c = ramp[idxs[i]]
    CODE_TO_COL[ch] = c
    const lum = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11
    CODE_GHOST[ch] = lum > 140 ? 0x661325 : lum > 68 ? 0x370a18 : 0x191a27
  }
}

// Merge horizontal RLE spans vertically when adjacent rows have identical (dx, len, ch).
// Packs as 5 ints per rect: [dx, dy, w, h, ch] — cuts Batch rect instances 35-55% with zero pixel change!
function packRects(grid, w, h, x0, y0) {
  const spans = [], espans = []
  let open = new Map()
  for (let j = 0; j < h; j++) {
    const row = j * w, dy = y0 + j
    const next = new Map()
    let i = 0
    while (i < w) {
      const ch = grid[row + i]
      if (!ch || !CODE_TO_COL[ch]) { i++; continue }
      let i1 = i + 1
      while (i1 < w && grid[row + i1] === ch) i1++
      const dx = x0 + i, len = i1 - i
      const key = ((dx + 512) << 18) | (len << 8) | ch
      const arr = CODE_EMIS[ch] ? espans : spans
      const prev = open.get(key)
      if (prev !== undefined) {
        arr[prev + 3]++
        next.set(key, prev)
      } else {
        const idx = arr.length
        arr.push(dx, dy, len, 1, ch)
        next.set(key, idx)
      }
      i = i1
    }
    open = next
  }
  return { spans: Int32Array.from(spans), espans: Int32Array.from(espans) }
}

// Compile an ASCII pixel-art blueprint into vertically-merged RLE rects + precomputed Scale2x (EPX) grid for RotSprite.
export function compileSprite(rows, ox, oy, rotReady = false) {
  const h = rows.length
  let w = 0
  for (let y = 0; y < h; y++) if (rows[y].length > w) w = rows[y].length
  const grid = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const line = rows[y]
    for (let x = 0; x < line.length; x++) {
      const ch = line.charCodeAt(x)
      if (ch !== 46 && ch !== 32 && CODE_TO_COL[ch]) grid[y * w + x] = ch
    }
  }
  const { spans, espans } = packRects(grid, w, h, -ox, -oy)
  let s2 = null, w2 = 0, h2 = 0
  if (rotReady) {
    w2 = w * 2; h2 = h * 2
    s2 = new Uint8Array(w2 * h2)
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
  }
  return { w, h, ox, oy, spans, espans, grid, s2, w2, h2, rotCache: rotReady ? new Map() : null }
}

function emitSpans(b, spans, espans, rx, ry, dir, z, mode, preFlipped) {
  const flash = mode === 1, ghost = mode === 2
  const table = ghost ? CODE_GHOST : CODE_TO_COL
  STY_SPAN.z = z
  b.style(STY_SPAN)
  for (let i = 0, n = spans.length; i < n; i += 5) {
    const dx = spans[i], dy = spans[i + 1], len = spans[i + 2], rh = spans[i + 3], ch = spans[i + 4]
    const col = flash ? (ch === 107 ? FLASH_OUT : FLASH_FILL) : table[ch]
    const sx = (preFlipped || dir > 0) ? rx + dx : rx - (dx + len)
    b.rect(sx, ry + dy, len, rh, col)
  }
  if (espans.length) {
    const em = (flash || ghost) ? 0 : 150
    if (em) {
      STY_ESPAN.z = z - 0.002
      STY_ESPAN.emis = em
      b.style(STY_ESPAN)
    }
    for (let i = 0, n = espans.length; i < n; i += 5) {
      const dx = espans[i], dy = espans[i + 1], len = espans[i + 2], rh = espans[i + 3], ch = espans[i + 4]
      const col = flash ? (ch === 107 ? FLASH_OUT : FLASH_FILL) : table[ch]
      const sx = (preFlipped || dir > 0) ? rx + dx : rx - (dx + len)
      b.rect(sx, ry + dy, len, rh, col)
    }
    if (em) b.style(STY_SPAN)
  }
}

// Fast 1:1 native pixel stamp into Batch with zero allocation and single style setup.
export function stamp(b, sp, x, y, dir = 1, z = 0.35, mode = 0) {
  emitSpans(b, sp.spans, sp.espans, round(x), round(y), dir, z, mode, false)
}

// Reusable scratch buffer for 1:1 RotSprite (handles up to 180x180 rotated weapons).
const RB_W = 180
const RB_BUF = new Uint8Array(RB_W * RB_W)
const RB_OUT = new Uint8Array(RB_W * RB_W)

// Crisp cached 1:1 Scale2x RotSprite rotated stamp with unbroken 1px ink outline.
export function stampRot(b, sp, x, y, angle, dir = 1, z = 0.35, mode = 0) {
  // Quantize to ~2 deg buckets and cache compiled RLE spans so idle/walk/repeated swing frames cost ~0 CPU!
  const qAng = round(angle * 28.6479)
  const key = (qAng << 1) | (dir > 0 ? 1 : 0)
  let cached = sp.rotCache.get(key)
  if (!cached) {
    const a = qAng / 28.6479
    const s2 = sp.s2, w2 = sp.w2, h2 = sp.h2
    const ox2 = sp.ox * 2 + 0.5, oy2 = sp.oy * 2 + 0.5
    const ca = cos(a), sa = sin(a)
    const corners = [
      [-sp.ox, -sp.oy], [sp.w - sp.ox, -sp.oy],
      [-sp.ox, sp.h - sp.oy], [sp.w - sp.ox, sp.h - sp.oy]
    ]
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9
    for (const [cu, cv] of corners) {
      const lu = cu, lv = -cv
      const sx = dir * (lu * ca - lv * sa)
      const sy = -(lu * sa + lv * ca)
      if (sx < minX) minX = sx; if (sx > maxX) maxX = sx
      if (sy < minY) minY = sy; if (sy > maxY) maxY = sy
    }
    const x0 = floor(minX) - 2, x1 = ceil(maxX) + 2
    const y0 = floor(minY) - 2, y1 = ceil(maxY) + 2
    const bw = min(RB_W, x1 - x0 + 1), bh = min(RB_W, y1 - y0 + 1)
    if (bw <= 0 || bh <= 0) return

    for (let j = 0; j < bh; j++) {
      const sy = y0 + j + 0.5, row = j * bw
      for (let i = 0; i < bw; i++) {
        const sx = (x0 + i + 0.5) * dir
        const lu = sx * ca - sy * sa
        const lv = -sx * sa - sy * ca
        const u2 = floor(ox2 + lu * 2)
        const v2 = floor(oy2 - lv * 2)
        RB_BUF[row + i] = (u2 >= 0 && v2 >= 0 && u2 < w2 && v2 < h2) ? s2[v2 * w2 + u2] : 0
      }
    }

    const K_CH = 107
    for (let j = 0; j < bh; j++) {
      const row = j * bw
      for (let i = 0; i < bw; i++) {
        const c = RB_BUF[row + i]
        if (c) { RB_OUT[row + i] = c; continue }
        const l = i > 0 && RB_BUF[row + i - 1] && RB_BUF[row + i - 1] !== K_CH
        const r = i + 1 < bw && RB_BUF[row + i + 1] && RB_BUF[row + i + 1] !== K_CH
        const u = j > 0 && RB_BUF[row - bw + i] && RB_BUF[row - bw + i] !== K_CH
        const d = j + 1 < bh && RB_BUF[row + bw + i] && RB_BUF[row + bw + i] !== K_CH
        RB_OUT[row + i] = (l || r || u || d) ? K_CH : 0
      }
    }

    cached = packRects(RB_OUT, bw, bh, x0, y0)
    if (sp.rotCache.size > 384) sp.rotCache.clear()
    sp.rotCache.set(key, cached)
  }
  emitSpans(b, cached.spans, cached.espans, round(x), round(y), dir, z, mode, true)
}

// =================================================================================================
// 1:1 NATIVE BAROQUE WEAPON BLUEPRINTS (ALL RotSprite-ready, dark forged iron + razor steel edge!)
// =================================================================================================

// Local coordinates are relative to the fist. Cut the steel at its final
// resolution once, then use the same rotation cache as the enemy equipment.
function forge(length, radius, scale=1, gripRoom=12) {
  const ox=round(gripRoom*scale), oy=round(radius*scale)
  const w=ox+round(length*scale)+2, h=oy*2+1
  const rows=Array.from({length:h},()=>Array(w).fill('.'))
  function mark(c, x, y, r=.51) {
    const cx=ox+x*scale, cy=oy+y*scale, d=r*scale
    for(let j=max(0,ceil(cy-d)); j<=min(h-1,cy+d); j++)
      for(let i=max(0,ceil(cx-d)); i<=min(w-1,cx+d); i++)
        if((i-cx)**2+(j-cy)**2<=d*d) rows[j][i]=c
  }
  function stroke(c, x, y, u, v, r=.55) {
    const n=max(1,ceil(Math.hypot(u-x,v-y)*scale*3))
    for(let t=0;t<=n;t++)mark(c,x+(u-x)*t/n,y+(v-y)*t/n,r)
  }
  function cut(c,...points) {
    for(let j=0;j<h;j++){
      const y=(j-oy+.01)/scale, xs=[]
      for(let a=0,b=points.length-2;a<points.length;b=a,a+=2){
        const v=points[a+1], t=points[b+1]
        if((v>y)!==(t>y))xs.push(points[a]+(y-v)*(points[b]-points[a])/(t-v))
      }
      xs.sort((a,b)=>a-b)
      for(let n=0;n<xs.length;n+=2)
        rows[j].fill(c,max(0,ceil(ox+scale*xs[n])),min(w,ceil(ox+scale*xs[n+1])))
    }
  }
  function handle(stop,tail=-7) {
    stroke('a',tail,0,stop,0,1.8)
    stroke('u',tail+1,-1,stop,-1)
    stroke('l',tail+1,0,stop,0)
    for(let x=tail+2;x<stop;x+=3)stroke('U',x,-1,x-1,1,.44)
    mark('g',tail,0,2)
    mark('Y',tail,-.5,1)
    mark('s',tail-1,0,.7)
  }
  function hinge(x,y,r) {
    mark('k',x,y,r+.65)
    mark('g',x,y,r)
    mark('Y',x,y-.5,r-.6)
    mark('q',x,y,r-.95)
    mark('a',x,y,r-1.3)
    mark('G',x,y,.99)
    mark('y',x-.5,y-.5,.72)
    mark('W',x-1,y-r+1,.56)
  }
  return {mark,stroke,cut,handle,hinge,finish:()=>compileSprite(rows.map(row=>row.join('')),ox,oy,true)}
}

// A pierced spine, a folding ratchet, and individually ground, forward
// raked teeth. The long handle slides out through the brass locking sleeve.
function saw(progress,portrait=false) {
  const h=11+round(12*progress), tip=h+(progress>=.6?31:26)
  const p=forge(tip+3,15,portrait?2.32:1)
  const {mark,cut,stroke}=p
  p.handle(h)
  if(progress>.15) {
    stroke('S',7,-1,h,-1,.84)
    stroke('s',7,1,h,1)
    for(const i of [6,10,h-5,h-3])stroke('G',i,-2,i,1,.7)
    if(h>15)cut('s',h-7,-1,h-11,-6,h-3,-4,h,0)
    if(h>15)stroke('M',h-10,-6,h-4,-4)
  }
  cut('a',h-3,1,h-2,-5,h+3,-9,tip-9,-9,tip-3,-12,tip-4,-9,tip,-7,
    tip-1,0,tip-5,5,tip-9,7,tip-8,4,h+4,3)
  cut('S',h-2,-3,h+3,-8,tip-9,-8,tip-3,-12,tip-5,-8,tip,-7,
    tip-2,-1,tip-7,5,h+2,2)
  cut('m',h+3,-8,tip-9,-9,tip-3,-12,tip-6,-7,h+5,-6)
  stroke('M',h+2,-8,tip-10,-9)
  stroke('W',tip-10,-9,tip-4,-11,.45)
  cut('s',h,-4,h+6,-6,tip-4,-7,tip-8,-1,h+3,1)
  cut('a',h+3,-4,h+6,-5,tip-7,-6,tip-10,-3,h+5,-2)
  stroke('g',h+4,-1,tip-10,-2)
  for(let i=h+6;i<=tip-9;i+=4) {
    mark('k',i,-4,1.1)
    mark('M',i-1,-5,.68)
  }
  cut('M',tip-5,-8,tip,-7,tip-1,0,tip-6,6,tip-9,7,tip-6,2)
  cut('W',tip,-7,tip-1,0,tip-7,6,tip-3,0)
  cut('m',h+2,.5,tip-5,-1,tip-8,3,h+3,3)
  const count=tip-h>26?5:4
  for(let i=0;i<count;i++){
    const x=h+2+i*5, y=1.8+i*.22
    cut('a',x-1,y-1,x+4,y-1,x+.5,y+6,x-1,y+2)
    cut('m',x-.3,y-1,x+4.2,y-1,x+.5,y+5)
    cut('W',x+1.7,y,x+4,y-.5,x+.5,y+5)
    stroke('S',x,y,x+.5,y+3,.44)
    if (portrait)stroke('a',x+2,y-.6,x+1.5,y+1,.26)
  }
  // A warm reflected edge and a stepped groove split the bright steel.
  stroke('M',h+3,1,tip-6,0,.54)
  stroke('G',h+4,-2,tip-9,-3,.49)
  cut('S',tip-4,-8,tip-1,-6,tip-3,-2,tip-7,3)
  cut('a',tip-5,-7,tip-3,-6,tip-6,-1,tip-9,2)
  cut('M',tip-8,-8,tip-4,-14,tip-4,-9,tip-6,-7)
  stroke('W',tip-8,-8,tip-4,-13,.53)
  mark('G',tip-5,-5,1.42)
  mark('y',tip-5,-5,.63)
  for (let i=h+5;i<tip-9;i+=5) {
    stroke('a',i,-9,i-1,-7,.58)
    stroke('M',i+1,-8,i,-7,.48)
  }
  cut('g',h-3,1,h-3,-5,h+3,-9,h+1,-4,h+6,0,h+2,3)
  stroke('Y',h-3,-4,h+2,-8)
  p.hinge(h,-1,3.5)
  if(portrait) {
    for(let i=0;i<8;i++)mark('y',h+cos(i*.7854)*2.7,-1+sin(i*.7854)*2.7,.3)
    stroke('M',h+4,-6.3,tip-8,-7.2,.29)
    stroke('q',h-1,-1,h+1,-1,.28)
    for (let i=h+5;i<tip-10;i+=4) {
      stroke('g',i,-5,i+1.5,-3,.3)
      mark('y',i,-5,.41)
      stroke('S',i,-8,i+2,-7,.25)
    }
    stroke('m',tip-3,-6,tip-2,-4,.32)
    stroke('W',tip-5,3,tip-2,-.5,.31)
    for(let x=h+6;x<tip-7;x+=3)stroke('S',x,-.5,x-1,1,.23)
  }
  return p.finish()
}

export const WP_PORTRAIT_CLEAVER = saw(0,true)

// The silver estoc is sheathed inside a vaulted reliquary. Both forms
// carry the same garnet cabochon and split, swept quillons.
function cathedral(progress) {
  const heavy=progress>=.5
  const p=forge(65,15,1,16)
  const {cut,stroke,mark}=p
  const L=42+round(21*progress), g=7+round(3*progress), w=3+round(3*progress)
  p.handle(g,-7-round(6*progress))
  for(const s of [-1,1]) {
    cut(s<0?'m':'s',g,0,g+1,s*w,L-13,s*(w-1),L+1,0)
    cut(s<0?'W':'M',g+2,s*w,L-13,s*(w-1),L+1,0,L-14,s*(w-2),g+2,s*(w-1.4))
    if(heavy) {
      cut('S',g+4,s*5,g+10,s*8,g+17,s*5,g+13,s*4)
      stroke('M',g+4,s*5,g+10,s*8)
      stroke('G',g+10,s*8,g+17,s*5)
    }
  }
  stroke('a',g,0,L-12,0,heavy?2.6:.65)
  stroke('m',L-12,0,L-2,0)
  if(heavy){
    for(let x=g+6;x<L-19;x+=8) {
      cut('G',x,-3,x+5,-2,x+8,0,x+5,3,x,3)
      cut('a',x+1,-2,x+5,-1.4,x+7,0,x+4,2,x+1,2)
      stroke('r',x+1,0,x+4,0)
      mark('Y',x,0,.85)
      mark('M',x+3,-4,.76)
    }
    cut('G',L-15,-2,L-7,0,L-15,3)
    stroke('y',L-15,-1,L-10,0)
  }
  for(const s of [-1,1]){
    const j=7+round(4*progress)
    cut('g',g-4,0,g-2,s*(j-3),g+4,s*(j+1),g+1,s*(j-3),g+6,s*2,g+11,0)
    stroke('Y',g-3,0,g-2,s*(j-3),.79)
    stroke('y',g-2,s*(j-3),g+3,s*j,.61)
    stroke('q',g,s*(j-4),g+3,s*2)
    stroke('G',g+1,s*4,g+10,0)
    if(heavy) {
      stroke('Y',g+1,s*5,g+10,s*8)
      mark('y',g+1,s*5,1.1)
      stroke('m',g-3,s*3,g-6,s*6)
    }
  }
  p.hinge(g,0,heavy?4:3)
  mark('R',g,0,heavy?2:1)
  mark('B',g,-.5,1)
  mark('y',g-1,-1,.62)
  return p.finish()
}
// Intermediate lock positions are forged once, like the endpoints.
export const SAW_FORMS = Array.from({length:7},(_,i)=>saw(i/6))
export const SWORD_FORMS = Array.from({length:7},(_,i)=>cathedral(i/6))

// Refined Victorian-Gothic dueling flintlock pistol forged with carved stock, brass trim & steel barrel.
function flintlock(scale) {
  const p = forge(20, 6, scale)
  const { mark, stroke, cut } = p
  cut('l', -4, 4, -3, 1, 2, -1, 5, -1, 4, 2, -1, 4)
  stroke('u', -3, 2.5, 2, 0, .55)
  mark('g', -3.5, 4, 1.1); mark('Y', -3.5, 3.6, .55)
  cut('a', 1, -2.2, 18.5, -2.2, 18.5, .8, 1, 1.0)
  stroke('S', 2, -1.8, 18, -1.9, .62)
  stroke('M', 5, -2.2, 17.5, -2.2, .42)
  stroke('W', 15.5, -2.2, 18.2, -2.2, .38)
  stroke('g', 2, .9, 14, .9, .52)
  stroke('S', 1.5, -2, 3, -4.4, .52); mark('G', 4.5, -2.4, .75)
  for (const bx of [9.5, 16]) { stroke('G', bx, -2.4, bx, 1.2, .52); mark('y', bx, -2.0, .4) }
  stroke('q', 1, 1.5, 4, 2.8, .42); stroke('g', 4, 2.8, 6.5, 1.2, .42)
  if(scale>1){
    stroke('m',6,-1.05,18,-1.05,.28)
    stroke('G',17,-2.6,17.6,1.2,.38)
    stroke('q',5,-1,8,.5,.65)
    mark('Y',5,-1,.74)
    mark('k',5,-1,.36)
  }
  return p.finish()
}
export const WP_PISTOL=flintlock(1)
export const PORTRAIT_PISTOL=flintlock(2.29)


// Father Valen's ecclesiastical scattergun: carved stock, steel lockplate and flared brass bell.
function blunderbuss() {
  const p = forge(28, 9)
  const { mark, stroke, cut } = p
  // Curved carved walnut stock behind the grip wrist (0,0) with brass buttcap.
  cut('l', -10, 5, -9, 2, -3, -1, 4, -1, 4, 2, -2, 2, -6, 6)
  stroke('u', -9, 3, -2, 0, .75)
  stroke('U', -7, 2, -1, -1, .48)
  stroke('l', -6, 5, -1, 1.5, .55)
  cut('g', -11, 5, -9, 1.5, -8, 2.5, -9.5, 6)
  mark('Y', -9.5, 2.5, .7)
  // Brass trigger guard & curved trigger under the grip.
  stroke('q', 0, 2, 2, 4, .52)
  stroke('g', 2, 4, 6.5, 3, .52)
  stroke('G', 6.5, 3, 7, 1, .45)
  stroke('s', 2.5, 1.5, 2, 3, .4)
  // Octagonal iron receiver, lockplate & swept flintlock cock.
  cut('a', 1, -2.2, 19, -2.5, 19, 1.8, 1, 1.6)
  stroke('s', 2, -1.8, 18.5, -2.1, .75)
  stroke('S', 3, -2.2, 18, -2.4, .52)
  stroke('M', 5, -2.4, 17, -2.5, .42)
  stroke('g', 2, 1.4, 16, 1.6, .62)
  // Flintlock hammer + brass pan.
  stroke('S', 2, -2, 3.5, -5.2, .62)
  stroke('M', 3.5, -5.2, 6, -4.4, .52)
  mark('G', 6, -2.5, 1.0)
  mark('y', 6, -2.8, .5)
  // Tarnished brass barrel rings.
  for (const bx of [10.5, 15.5]) {
    stroke('q', bx, -2.8, bx, 2.1, .78)
    stroke('G', bx - .3, -2.5, bx - .3, 1.4, .52)
    mark('y', bx - .3, -2.2, .52)
  }
  // Ribbed flared brass bell-muzzle with recessed dark bore lip.
  cut('q', 17.5, -2.7, 24.5, -5.2, 25.5, -4.4, 25.5, 3.6, 24.5, 4.4, 17.5, 2.0)
  cut('g', 18, -2.2, 24, -4.4, 24.5, 3.3, 18, 1.4)
  cut('G', 18.5, -2.0, 23.8, -3.9, 23.8, -.6, 18.5, -.2)
  stroke('Y', 19, -2.4, 24.2, -4.3, .55)
  stroke('y', 21, -3.4, 24.4, -4.5, .42)
  stroke('q', 21.5, -3.7, 21.5, 2.9, .52)
  stroke('k', 25.2, -3.6, 25.2, 2.8, .68)
  stroke('Y', 24.6, -4.5, 24.6, -1.5, .44)
  return p.finish()
}
export const WP_BLUNDERBUSS = blunderbuss()

// Father Valen's transforming ecclesiastical poleaxe: compact 1H bearded executioner axe
// that telescopes along a brass locking track into a sweeping 2H cathedral halberd-axe.
function valenAxe(ext) {
  const head = ext ? 42 : 25
  const tip = ext ? 60 : 39
  const p = forge(tip + 3, ext ? 18 : 16)
  const { mark, stroke, cut } = p
  // Heavy iron-shod ash haft from pommel (-10) to axe socket.
  stroke('a', -10, 0, head + 5, 0, ext ? 1.85 : 1.75)
  stroke('l', -9, 0, head + 2, 0, 1.1)
  // Leather grip bindings (rear grip on both; extended form adds mid-shaft sliding rail + second grip).
  const wrapEnd = ext ? 9 : 11
  stroke('u', -8, -.8, wrapEnd, -.8, .72)
  for (let x = -7; x <= wrapEnd; x += 3) stroke('U', x, -1.2, x - 1, 1.2, .45)
  if (ext) {
    // Exposed steel telescoping lock-rail between rear and forward grips.
    stroke('s', 10, -.9, 17, -.9, .78)
    stroke('M', 10.5, -1.2, 16.5, -1.2, .44)
    stroke('g', 10, -1.7, 10, 1.7, .66)
    stroke('Y', 10, -1.5, 10, .2, .42)
    // Forward two-hand grip wrap (centered around x=20..29 for Valen's off-hand brace).
    stroke('u', 17, -.8, 29, -.8, .78)
    for (let x = 18; x <= 28; x += 3) stroke('U', x, -1.2, x - 1, 1.2, .45)
    // Upper reinforced steel/brass collar shaft toward halberd head.
    stroke('s', 30, -.9, head, -.9, .88)
    stroke('S', 30.5, -1.2, head - 1, -1.2, .48)
    for (const bx of [29.5, 36]) {
      stroke('g', bx, -2.0, bx, 2.0, .72)
      stroke('Y', bx - .2, -1.8, bx - .2, .2, .44)
    }
  } else {
    stroke('s', 12, -.8, head - 2, -.8, .78)
    stroke('S', 13, -1.1, head - 3, -1.1, .45)
    stroke('g', 12, -1.8, 12, 1.8, .66)
    stroke('Y', 12, -1.6, 12, .2, .4)
  }
  // Pommel cap & ecclesiastical spike at (-10, 0).
  cut('g', -11.5, 0, -9.2, -2.3, -7.2, -1.7, -7.2, 1.7, -9.2, 2.3)
  stroke('Y', -10.5, -.3, -8.5, -1.7, .48)
  mark('s', -11.5, 0, .55)

  // Sweeping bearded crescent axe blade on +y (leading cutting edge!).
  const bx0 = head - (ext ? 7 : 5)
  const bx1 = head + (ext ? 12 : 10)
  const beard = ext ? 16.5 : 14.0
  // Dark forged iron cheek & body silhouette.
  cut('a',
    head - 3, 1.2,
    head + 6, 1.2,
    bx1 - 1, 4.5,
    bx1 + 1.5, beard * 0.52,
    bx1 - 1.5, beard * 0.86,
    head + 2, beard,
    bx0 - 3, beard * 0.88,
    bx0 - 4.5, beard * 0.62,
    bx0 + 1.5, beard * 0.56,
    head - 1, 4.2
  )
  // Mid-steel bevel plane.
  cut('S',
    head - 1, 2.0,
    head + 5.5, 2.0,
    bx1 - 1.2, 4.8,
    bx1 + .8, beard * 0.52,
    bx1 - 2, beard * 0.82,
    head + 2, beard - 1.1,
    bx0 - 2.5, beard * 0.84,
    bx0 - 3.5, beard * 0.65,
    bx0 + 2.2, beard * 0.55,
    head + .5, 4.0
  )
  // Deep recessed iron fuller inside the cheek.
  cut('a',
    head, 3.2,
    head + 5, 3.8,
    head + 6.5, beard * 0.58,
    head + 2.5, beard * 0.68,
    head - 1.5, beard * 0.52
  )
  // Pierced Gothic teardrop / lancet cutout inside the bearded blade.
  cut('k', head + 2.2, 4.8, head + 4.4, 6.2, head + 3.4, 8.6, head + 1.4, 7.2)
  stroke('M', head + 1.6, 5.2, head + 3.8, 6.0, .42)
  // Clotted wine blood stains along the lower cutting belly.
  cut('w', head - 1, beard * 0.66, head + 6.5, beard * 0.62, head + 5.2, beard * 0.84, head - 2.2, beard * 0.8)
  cut('r', head + 1, beard * 0.70, head + 7.2, beard * 0.68, head + 6.0, beard * 0.85, head + .5, beard * 0.83)
  stroke('R', head + 3, beard * 0.73, head + 7.2, beard * 0.72, .52)
  // Gleaming razor moon-crescent outer edge (M -> W).
  stroke('M', bx1 - 1.5, 4.5, bx1 + 1.1, beard * 0.52, .85)
  stroke('M', bx1 + 1.1, beard * 0.52, bx1 - 1.6, beard * 0.84, .85)
  stroke('M', bx1 - 1.6, beard * 0.84, head + 2, beard - .4, .82)
  stroke('M', head + 2, beard - .4, bx0 - 2.8, beard * 0.86, .75)
  stroke('W', bx1 - .8, 4.8, bx1 + 1.3, beard * 0.52, .48)
  stroke('W', bx1 + 1.3, beard * 0.52, bx1 - 1.2, beard * 0.84, .48)
  stroke('W', bx1 - 1.2, beard * 0.84, head + 2, beard - .2, .46)
  stroke('W', head + 1.5, beard - .3, bx0 - 3.6, beard * 0.76, .42)

  // Reverse curved cathedral war-pick / crow's-beak on -y!
  const pickH = ext ? -11.5 : -9.0
  cut('a', head - 2, -1.2, head + 4.5, -1.2, head + 2.5, -5.5, head - 3.5, pickH, head - 5.5, pickH + 2.5, head - 1.5, -4.5)
  cut('S', head - 1, -1.8, head + 3.4, -1.8, head + 1.8, -5.2, head - 3.2, pickH + .6, head - 4.2, pickH + 2.2, head - 1, -4.4)
  stroke('M', head + 2.4, -3.5, head - 3.3, pickH + .4, .52)
  stroke('W', head - 1.5, -7.2, head - 3.5, pickH + .2, .42)

  // Forward spear-pike finial along +x (compact thorn point on 1H; tall cathedral lance on 2H).
  const spikeLen = ext ? 17 : 10
  cut('a', head + 3, -2.6, head + 6 + spikeLen, 0, head + 3, 2.6)
  cut('S', head + 4, -1.8, head + 5.5 + spikeLen, 0, head + 4, .4)
  cut('m', head + 4, -1.4, head + 4.5 + spikeLen, -.2, head + 4, 0)
  stroke('W', head + 5, -.8, head + 5.5 + spikeLen, 0, .42)
  stroke('s', head + 4, .6, head + 4 + spikeLen * 0.8, .4, .48)

  // Ornate brass ecclesiastical socket collar & broken-ring hinge boss.
  cut('q', head - 4.5, -2.8, head + 5.5, -2.5, head + 6.5, 0, head + 5.5, 2.5, head - 4.5, 2.8)
  cut('g', head - 3.5, -2.2, head + 4.8, -2.0, head + 5.5, 0, head + 4.8, 2.0, head - 3.5, 2.2)
  stroke('Y', head - 3.2, -2.1, head + 4.5, -1.8, .55)
  stroke('G', head - 2.5, 1.8, head + 4, 1.6, .52)
  p.hinge(head + .5, 0, ext ? 3.2 : 2.8)
  return p.finish()
}
export const WP_VALEN_AXE_1H = valenAxe(false)
export const WP_VALEN_AXE_2H = valenAxe(true)

// Brick Executioner's carved cathedral stone column-slab — monolithic chipped gravestone cleaver!
export const WP_CATHEDRAL_SLAB = (() => {
  const p = forge(40, 10)
  const { mark, stroke, cut } = p
  p.handle(5)
  // Heavy fractured limestone monument slab with chipped bevels & notched smashing head!
  cut('a', 3, -7.8, 35, -7.6, 38.5, -4.6, 39.0, 4.4, 35.5, 7.6, 3, 7.8)
  cut('j', 4, -7.0, 34.5, -6.8, 37.5, -4.0, 38.0, 3.8, 35, 6.8, 4, 7.0)
  cut('O', 5, -6.2, 34, -6.0, 36.8, -3.5, 37.0, 3.2, 34.5, 6.0, 5, 6.2)
  cut('i', 5.5, -6.0, 33.5, -5.8, 35.5, -2.2, 5.5, -2.2)
  stroke('P', 6, -6.0, 33, -5.8, .6)
  stroke('o', 5, 4.8, 34, 4.6, .95)
  // Chipped notches carved out of the weathered stone edge!
  mark('k', 17, -7.4, 1.2); mark('k', 28, 7.2, 1.3); mark('k', 38.2, -1.2, 1.1)
  // Recessed cathedral gothic lancet cross relief & heavy iron clamping bands!
  for (const x of [11, 22]) {
    cut('j', x - 3.6, -4.4, x + 3.6, -4.4, x + 3.6, 4.4, x - 3.6, 4.4)
    cut('a', x - 2.6, -3.4, x + 2.6, -3.4, x + 2.6, 3.4, x - 2.6, 3.4)
    stroke('G', x, -2.8, x, 2.8, .62)
    stroke('Y', x - 2.0, -.5, x + 2.0, -.5, .58)
    stroke('I', x - 3.8, -4.2, x - 3.8, 4.2, .48)
  }
  for (const bx of [4.8, 16.5, 27.5]) {
    stroke('a', bx, -7.6, bx, 7.6, .92)
    stroke('S', bx - .4, -6.8, bx - .4, 1.8, .55)
    mark('G', bx, -4.2, .65); mark('G', bx, 4.2, .65)
  }
  // Heavy clotted crimson blood encrusting the smashing monolith head!
  cut('w', 29.5, -5.4, 37.5, -4.0, 38.0, 4.2, 28.5, 5.8)
  cut('r', 31.5, -3.8, 37.0, -2.8, 37.2, 3.4, 30.5, 4.2)
  stroke('R', 33, -2.2, 36.8, 2.0, .75)
  return p.finish()
})()

// Street procession weapons — forged at consistent hand-pixelled metal/wood/brass density!
export const WP_TORCH = (() => {
  const p = forge(26, 7)
  const { mark, stroke, cut } = p
  p.handle(13)
  // Forged iron brazier cage & smoldering crimson-gold embers at the head!
  cut('a', 12.5, -3.8, 21.5, -5.6, 23.5, 0, 21.5, 5.6, 12.5, 3.8)
  cut('g', 13, -2.8, 15.8, -4.2, 15.8, 4.2, 13, 2.8)
  stroke('Y', 14.2, -3.6, 14.2, 2.2, .56)
  cut('r', 16, -3.4, 21.5, -4.0, 22.2, 0, 21.5, 4.0, 16, 3.4)
  cut('B', 17.5, -2.4, 21.2, -2.6, 21.2, 2.6, 17.5, 2.4)
  mark('E', 19.6, 0, 2.1); mark('e', 19.6, -.4, 1.15)
  // Curved forged iron brazier ribs + cross-hoop gripping the coals!
  stroke('S', 13.5, -3.8, 22, -5.2, .6); stroke('M', 15.5, -4.2, 21.5, -5.0, .42)
  stroke('s', 13.5, 3.8, 22, 5.2, .6)
  stroke('a', 14, 0, 22.8, 0, .58)
  stroke('S', 19.5, -4.8, 19.5, 4.8, .48)
  return p.finish()
})()

export const WP_MOB_CLEAVER = (() => {
  const p = forge(32, 9)
  const { mark, stroke, cut } = p
  p.handle(8)
  // Heavy notched butcher's meat cleaver with forged iron spine, fuller & bloodied razor edge!
  cut('a', 7, -2.2, 29, -4.2, 31, -2.0, 30.5, 4.5, 27, 7.2, 11, 6.2, 8.5, 2.0)
  cut('S', 8.5, -1.6, 28.5, -3.4, 30, -1.6, 29.5, 3.8, 26.5, 6.0, 12, 5.0, 9.5, 1.5)
  cut('a', 11, -1.2, 25, -2.0, 25, 1.2, 11, 1.0)
  mark('k', 26, -1.5, 1.1)
  cut('w', 13, 2.5, 28, 2.2, 27, 5.5, 12, 4.8)
  cut('r', 15, 3.2, 27.5, 3.0, 26.5, 5.2, 14, 4.5)
  stroke('M', 11.5, 5.6, 27, 6.8, .75); stroke('W', 13, 5.8, 26.5, 6.8, .44)
  stroke('M', 10, -2.4, 28.5, -3.9, .48)
  stroke('g', 8, -2.4, 8, 2.4, .75); mark('Y', 8, -1.2, .5)
  return p.finish()
})()

export const WP_PITCHFORK = (() => {
  const p = forge(45, 9)
  const { mark, stroke, cut } = p
  stroke('a', -9, 0, 30, 0, 1.45); stroke('l', -8, 0, 29, 0, .92)
  stroke('u', -7, -.6, 28, -.6, .55)
  cut('g', 25, -2.2, 31, -2.6, 32, 0, 31, 2.6, 25, 2.2)
  stroke('Y', 26, -2.0, 30.5, -2.2, .48)
  // Swept curved iron cathedral trident tines!
  for (const s of [-1, 1]) {
    cut('a', 30, s * 1.5, 34, s * 6.5, 43.5, s * 6.0, 35, s * 4.2, 31.5, s * 1.2)
    stroke('S', 31, s * 2.0, 34.5, s * 5.8, .65)
    stroke('M', 34.5, s * 5.8, 43.0, s * 5.8, .62)
    stroke('W', 38.5, s * 5.8, 43.5, s * 5.9, .38)
  }
  cut('a', 31, -1.5, 45.5, 0, 31, 1.5)
  stroke('M', 32, -.5, 44.5, -.2, .55); stroke('W', 37, -.3, 45.5, 0, .38)
  return p.finish()
})()

export const WP_MUSKET = (() => {
  const p = forge(38, 7)
  const { mark, stroke, cut } = p
  // Carved long rifle stock & dark walnut forearm.
  cut('l', -11, 4.2, -9, .6, 2, -1.2, 22, -1.2, 22, 1.4, 2, 1.8, -4, 1.8, -8, 4.8)
  stroke('u', -10, 2.2, 20, -.4, .65); stroke('U', -7, 1.4, 18, -.6, .4)
  cut('g', -11.5, 4.2, -9.5, .5, -8.5, 1.2, -10.2, 4.8)
  // Long octagonal steel rifle barrel + brass barrel bands + bayonet lug!
  cut('a', 2, -2.4, 34, -2.2, 34, .2, 2, .2)
  stroke('S', 3, -1.8, 33.5, -1.8, .62)
  stroke('M', 5, -2.2, 33, -2.1, .44)
  stroke('W', 26, -2.2, 33.5, -2.1, .35)
  for (const bx of [11, 21, 29]) { stroke('G', bx, -2.5, bx, 1.4, .58); mark('y', bx, -2.1, .4) }
  // Flintlock hammer & brass lockplate + trigger guard.
  stroke('S', 2, -2.0, 3.8, -4.8, .55); stroke('M', 3.8, -4.8, 6, -4.0, .42)
  mark('G', 5.5, -1.6, .9); mark('y', 5.5, -1.9, .45)
  stroke('g', 0, 1.6, 4.5, 3.2, .45); stroke('G', 4.5, 3.2, 7.5, 1.5, .42)
  // Bayonet spike under muzzle!
  stroke('S', 29, .6, 36.5, .6, .48); stroke('W', 32, .5, 37, .5, .32)
  return p.finish()
})()

// Relics of the three guilds. The anvil is chased with a rose of six nails.
function guildIron(kind,n,bow=0){
 const {handle,stroke:L,cut:C,mark:M,hinge:H,finish}=forge(n+2,17)
 handle(kind===2?12:kind===3?n-14:6)
 if(kind===2){
  H(12,0,2.5)
  const count=round((n-20)/4)
  for(let i=0;i<=count;i++){
   const u=i/count,x=12+(n-20)*u,y=round(bow*4*u*(1-u))
   L('k',x-2,y,x+2,y,1.6);L(i%2?'m':'G',x-2,y-1,x+2,y-1)
   L('s',x-2,y+1,x+2,y+1);M('W',x-1,y-1)
   if(i%2)L('Y',x,y-1,x,y+1)
  }
  const c=n-8
  for(let j=0;j<8;j++){
   const a=j*Math.PI/4,x=Math.cos(a),y=Math.sin(a)
   C('M',c+4*x-2*y,4*y+2*x,c+9*x,9*y,c+4*x+2*y,4*y-2*x)
   L('s',c+4*x,4*y,c+8*x,8*y)
  }
  H(c,0,6);M('r',c,0,3);M('E',c,0,1.4);M('P',c-1,-1)
 }else if(kind===3){
  const c=n-9
  L('s',10,0,c,0,2);L('M',10,-1,c,-1)
  for(let i=11;i<c;i+=6)L('G',i,-2,i,2)
  C('a',c-11,-14,c+10,-14,c+7,-5,c+9,1,c+5,9,c,15,c-6,8,c-9,0,c-7,-6)
  C('m',c-10,-13,c+9,-13,c+6,-8,c-7,-8)
  L('W',c-9,-13,c+8,-13);L('G',c-7,-8,c+6,-8)
  for(const d of [-1,1]){
   L('G',c+d*7,-6,c+d*6,5);L('M',c+d*6,5,c,13)
   L('s',c+d*3,5,c,11);M('Y',c+d*6,-6,1)
  }
  H(c,0,6);L('Y',c,-4,c,4);L('y',c-3,-1,c+3,-1)
  M('e',c,-1)
 }else{
  C('s',6,-2,n-10,-3,n,-6,n-5,0,n-13,3,6,2)
  C('M',8,1,n-12,0,n,-6,n-6,1,n-13,3)
  L('W',10,2,n-12,2);L('g',9,-1,n-10,-2)
  for(const d of [-1,1]){
   L('g',6,0,8,d*6,1.2);L('Y',8,d*6,12,d*7)
   M('y',12,d*7)
  }
  H(7,0,3);M('E',7,0)
 }
 return finish()
}
const relicCache=new Map()
export function relic(kind,length,bend=0){
 const n=round(length),key=kind*10000+n*100+bend
 if(!relicCache.has(key))relicCache.set(key,guildIron(kind,n,bend))
 return relicCache.get(key)
}
export const VOTIVE_BELL=(()=>{
 const {handle,stroke:L,cut:C,hinge:H,mark:M,finish}=forge(28,13)
 handle(12);H(10,0,3)
 C('g',11,-2,14,-6,21,-7,24,-10,24,11,20,7,14,6,11,3)
 L('Y',14,-4,22,-6,1);L('q',14,4,22,6,1);L('y',23,-10,23,10)
 L('q',24,-8,24,8);M('Y',26,0,2);M('e',26,-1)
 H(17,0,3)
 return finish()
})()
