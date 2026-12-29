// Crisp Canvas2D combat debug overlay for ?lab=1 mode.
// Draws true Hunt collision geometry, phase timelines, parry windows, hitstop, and input buffer.
import { W, H } from '../world/city.js'

const { cos, sin, max, min, round } = Math

function drawBox(ctx, b, stroke, fill, label = null) {
  if (!b) return
  const x = b.x0, y = b.y0, w = b.x1 - b.x0, h = b.y1 - b.y0
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h) }
  ctx.strokeStyle = stroke
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
  if (label) {
    ctx.font = 'bold 5.5px monospace'
    const tw = ctx.measureText(label).width
    ctx.fillStyle = 'rgba(7,6,12,0.72)'
    ctx.fillRect(x - 1, y - 7.5, tw + 2.5, 6.5)
    ctx.fillStyle = stroke
    ctx.fillText(label, x, y - 2)
  }
}

function drawCapsule(ctx, ax, ay, bx, by, r, stroke, fill) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (fill) {
    ctx.strokeStyle = fill
    ctx.lineWidth = max(1, r * 2)
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke()
  }
  ctx.strokeStyle = stroke
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke()
  if (r > 0.5) {
    ctx.setLineDash([2, 2])
    ctx.beginPath(); ctx.arc(ax, ay, r, 0, Math.PI * 2); ctx.stroke()
    ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.stroke()
    ctx.setLineDash([])
  }
  ctx.restore()
}

export class LabOverlay {
  constructor(stageEl) {
    this.canvas = document.createElement('canvas')
    this.canvas.id = 'lab-overlay'
    this.canvas.setAttribute('aria-hidden', 'true')
    Object.assign(this.canvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '4'
    })
    stageEl.appendChild(this.canvas)
    this.ctx = this.canvas.getContext('2d')
    this.visible = true
    this.resize()
  }

  dispose() {
    this.canvas.remove()
  }

  resize() {
    const stageEl = this.canvas.parentElement
    const rect = stageEl?.getBoundingClientRect() || { width: 1280, height: 720 }
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = max(1, round(rect.width * dpr))
    const h = max(1, round(rect.height * dpr))
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    this.stageW = rect.width
    this.stageH = rect.height
    this.dpr = dpr
  }

  draw(snap, cam, perf = null) {
    if (!this.visible) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
      return
    }
    this.resize()
    const ctx = this.ctx
    const cw = this.canvas.width, ch = this.canvas.height
    ctx.clearRect(0, 0, cw, ch)

    const stageEl = this.canvas.parentElement
    const viewEl = document.getElementById('view')
    const sr = stageEl?.getBoundingClientRect() || { left: 0, top: 0, width: this.stageW, height: this.stageH }
    const vr = viewEl?.getBoundingClientRect() || sr
    const vx = (vr.left - sr.left) * this.dpr
    const vy = (vr.top - sr.top) * this.dpr
    const sx = (vr.width * this.dpr) / W
    const sy = (vr.height * this.dpr) / H

    const cx = (cam?.x || 0) + (cam?.shakeX || 0)
    const cy = (cam?.y || 0) + (cam?.shakeY || 0)

    // World-space collision geometry pass mapped exactly onto #view's live rect (handles overscan & zoom)
    ctx.save()
    ctx.translate(vx, vy)
    ctx.scale(sx, sy)
    ctx.translate(-cx, -cy)

    const h = snap.hero
    const e = snap.enemy

    // Ground plane & distance ruler
    const groundY = h.y
    ctx.strokeStyle = 'rgba(200,220,255,0.22)'
    ctx.lineWidth = 0.7
    ctx.setLineDash([3, 3])
    ctx.beginPath(); ctx.moveTo(cx, groundY + 0.5); ctx.lineTo(cx + W, groundY + 0.5); ctx.stroke()
    ctx.setLineDash([])

    if (e && !document.getElementById('prompt')?.textContent) {
      const yR = groundY + 9
      ctx.strokeStyle = 'rgba(255,220,130,0.75)'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(h.x, yR); ctx.lineTo(e.x, yR)
      ctx.moveTo(h.x, yR - 3); ctx.lineTo(h.x, yR + 3)
      ctx.moveTo(e.x, yR - 3); ctx.lineTo(e.x, yR + 3)
      ctx.stroke()
      ctx.fillStyle = '#ffe59c'
      ctx.font = 'bold 6px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(`${snap.distance}px`, (h.x + e.x) * 0.5, yR + 7)
      ctx.textAlign = 'left'
    }

    // Hero hurtbox (green normal, cyan i-frames, gold counter/parry-ready)
    const hColor = h.ifr > 0 || h.stepIfr > 0 ? '#3ee7ff' : (h.counterTime > 0 ? '#ffe066' : '#52f078')
    const hFill = h.ifr > 0 || h.stepIfr > 0 ? 'rgba(62,231,255,0.16)' : 'rgba(82,240,120,0.10)'
    drawBox(ctx, h.box, hColor, hFill, `H:${h.act}`)

    // Hero active/windup/recovery blade sweep line
    if (h.blade) {
      const bl = h.blade
      const tx = bl.x + cos(bl.angle) * bl.len * bl.d
      const ty = bl.y - sin(bl.angle) * bl.len
      const bCol = h.phase === 'active' ? '#ff4757' : (h.phase === 'windup' ? '#ffbd44' : '#7ea8d8')
      ctx.save()
      ctx.strokeStyle = bCol
      ctx.lineWidth = h.phase === 'active' ? 2.2 : 1.1
      ctx.beginPath(); ctx.moveTo(bl.baseX, bl.baseY); ctx.lineTo(bl.x, bl.y); ctx.lineTo(tx, ty); ctx.stroke()
      ctx.fillStyle = bCol
      ctx.beginPath(); ctx.arc(tx, ty, 1.8, 0, Math.PI * 2); ctx.fill()
      ctx.restore()
    }

    // Enemy hurtbox
    if (e && e.box) {
      const eCol = e.act === 'kneel' ? '#ffde59' : (e.parryEligible ? '#ffe066' : (e.unparryableWarn ? '#ff3848' : '#e4a0ff'))
      const eFill = e.act === 'kneel' ? 'rgba(255,222,89,0.2)' : 'rgba(228,160,255,0.10)'
      drawBox(ctx, e.box, eCol, eFill, `${e.type}:${e.act}`)
      // Enemy parry window indicator badge above head
      if (e.parryEligible) {
        ctx.fillStyle = '#ffe066'
        ctx.font = 'bold 6.5px monospace'
        ctx.fillText('★ PARRY', e.box.x0, e.box.y0 - 9)
      } else if (e.unparryableWarn) {
        ctx.fillStyle = '#ff3848'
        ctx.font = 'bold 6.5px monospace'
        ctx.fillText('✕ NO PARRY', e.box.x0, e.box.y0 - 9)
      }
      // Enemy swept melee volumes
      for (const v of e.volumes) {
        const stroke = v.state === 'active' ? '#ff2e43'
          : (v.state === 'prime' ? '#ff9f1c'
            : (v.state === 'recovery' ? 'rgba(130,175,220,0.55)' : 'rgba(255,214,102,0.55)'))
        const fill = v.state === 'active' ? 'rgba(255,46,67,0.30)'
          : (v.state === 'prime' ? 'rgba(255,159,28,0.16)' : null)
        if (v.kind === 'seg') {
          drawCapsule(ctx, v.ax, v.ay, v.bx, v.by, v.r, stroke, fill)
        } else {
          const tx = v.x + cos(v.angle) * v.len * v.d
          const ty = v.y - sin(v.angle) * v.len
          drawCapsule(ctx, v.x, v.y, tx, ty, v.r, stroke, fill)
          if (!v.skipArm) drawCapsule(ctx, v.baseX, v.baseY, v.x, v.y, v.r * 0.65, stroke, null)
        }
      }
    }

    // Projectiles (bullets, embers, bombs)
    for (const d of snap.projectiles.darts) {
      const col = d.player ? '#7ce8ff' : (d.holy ? '#ff9f43' : (d.bomb ? '#ff5f40' : '#ffe066'))
      ctx.fillStyle = col
      ctx.beginPath(); ctx.arc(d.x, d.y, d.bomb ? 4 : 2.2, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = col
      ctx.lineWidth = 0.8
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.vx * 1.4, d.y + d.vy * 1.4); ctx.stroke()
    }
    // Shockwaves
    for (const w of snap.projectiles.waves) {
      const col = w.player ? '#7ce8ff' : '#ff5544'
      drawBox(ctx, { x0: w.x - w.r, x1: w.x + w.r, y0: w.y - 16, y1: w.y }, col, w.player ? 'rgba(124,232,255,0.2)' : 'rgba(255,85,68,0.24)', w.player ? 'P-WAV' : 'WAV')
    }
    // Malakor Pillars
    for (const p of snap.projectiles.pillars) {
      const isActive = p.warn <= 0
      const col = isActive ? '#ff2e43' : '#ffcf5c'
      const fill = isActive ? 'rgba(255,46,67,0.28)' : 'rgba(255,207,92,0.12)'
      drawBox(ctx, { x0: p.x - p.r, x1: p.x + p.r, y0: 20, y1: p.y }, col, fill, isActive ? `ACT:${p.active}` : `WRN:${p.warn}`)
    }
    // Fires
    for (const f of snap.projectiles.fires) {
      const col = f.enemy ? '#ff4757' : '#ff9f43'
      drawBox(ctx, { x0: f.x - f.r, x1: f.x + f.r, y0: f.y - 14, y1: f.y }, col, 'rgba(255,159,67,0.15)', f.enemy ? 'E-FIRE' : 'FIRE')
    }

    ctx.restore()

    // Screen-space readable telemetry strip anchored inside #stage below the top-left game HUD
    const pad = round(10 * this.dpr)
    // HUD uses container-width units. Reserve the entire conditions row even
    // while empty so the timeline never jumps when a buff starts or ends.
    const topY = round(this.stageW * .104 * this.dpr)
    const fs = max(10, round(10.5 * this.dpr))
    ctx.save()
    ctx.font = `600 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`
    const lh = round(fs * 1.38)
    const boxW = round(min(this.stageW < 1024 ? 220 : 495, this.stageW * .365) * this.dpr)
    const lines = [
      `CLK ${snap.clock}  TIME ${snap.time}  ${snap.paused ? 'PAUSED' : `${snap.timeScale}x`}  DIST ${snap.distance}px  HITSTOP ${snap.freeze > 0 ? `★ ${snap.freeze}f` : '0f'}`,
      `HERO  ${h.act.toUpperCase()} f${h.age}/${h.span} [${h.phase}] HP ${h.hp}/${h.maxHp} SP ${h.sp} IFR ${h.ifr}/${h.stepIfr}`,
      `WPN   ${h.stance.name} (${h.stance.trait})  RALLY ${h.rally}  CNT ${h.counterTime}`,
      e ? `FOE   ${snap.actor.id} ${e.act.toUpperCase()} f${e.age}/${e.span} [${e.phaseState}] HP ${e.hp}/${e.maxHp} PS ${e.poise}/${e.poiseMax} BL ${e.bleed}/${e.bleedMax}` : 'FOE   none',
      `ATK   ${snap.attack.id} (${snap.attack.kind}) wind:${snap.attack.wind} ${snap.attack.parryable ? (e?.parryEligible ? '★PARRY-NOW' : 'PARRYABLE') : 'UNPARRYABLE'}${snap.attack.armor ? ' ARMOR' : ''}`,
      `BUF   pend:${snap.input.pending ? `${snap.input.pending.name}(${snap.input.pending.life})` : '—'}  last:${snap.input.lastConsumed ? `${snap.input.lastConsumed.name} +${snap.input.lastConsumed.latencyTicks}t` : '—'}`
    ]
    if (perf) {
      lines.push(`LIVE  rAF ${perf.lastDt.toFixed(1)}ms avg ${perf.meanDt.toFixed(1)} p95 ${perf.p95Dt.toFixed(1)} max ${perf.maxDt.toFixed(1)} drop25:${perf.drops25} drop33:${perf.drops33}`)
    }
    if (this.stageW < 1024) {
      lines.splice(0, lines.length,
        `T ${snap.clock}  ${snap.distance}px  STOP ${snap.freeze}f`,
        `${h.act} ${h.age}  IFR ${h.ifr}/${h.stepIfr}`,
        `${e?.phaseState || '—'}  ${e?.age ?? 0}/${e?.span ?? 0}`,
        e?.parryEligible ? '★ PARRY NOW' : snap.attack.id,
        `BUF ${snap.input.pending?.name || '—'}  ${perf ? perf.lastDt.toFixed(1)+'ms' : ''}`)
    }
    const barH = round(12 * this.dpr)
    const boxH = round(12 * this.dpr) + lines.length * lh + (e && e.act === 'swing' && e.span > 0 ? barH + 8 * this.dpr : 0)

    ctx.fillStyle = 'rgba(7, 6, 12, 0.84)'
    ctx.strokeStyle = snap.freeze > 0 ? '#ffbd44' : 'rgba(206, 165, 104, 0.72)'
    ctx.lineWidth = max(1, this.dpr)
    ctx.fillRect(pad, topY, boxW, boxH)
    ctx.strokeRect(pad, topY, boxW, boxH)

    lines.forEach((line, i) => {
      if (i === 0 && snap.freeze > 0) ctx.fillStyle = '#ffcf5c'
      else if (line.includes('★') && e?.parryEligible) ctx.fillStyle = '#ffe066'
      else if (i === 4 && !snap.attack.parryable) ctx.fillStyle = '#ff7675'
      else if (i === 6) ctx.fillStyle = '#7ce8ff'
      else ctx.fillStyle = '#f3e6cf'
      ctx.fillText(line, pad + 8 * this.dpr, topY + 6 * this.dpr + (i + 0.85) * lh, boxW - 16 * this.dpr)
    })

    // Enemy Attack Phase Timeline Bar (windup / parry window / active / recovery)
    if (e && e.act === 'swing' && e.span > 0) {
      const bx = pad + 8 * this.dpr
      const by = topY + lines.length * lh + 10 * this.dpr
      const bw = boxW - 16 * this.dpr
      const bh = round(8 * this.dpr)
      const span = max(1, e.span)
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ctx.fillRect(bx, by, bw, bh)
      // Windup fill
      const windEnd = snap.attack.wind || 0
      ctx.fillStyle = 'rgba(255,189,68,0.45)'
      ctx.fillRect(bx, by, bw * min(1, windEnd / span), bh)
      // Parry window highlight
      if (e.parryWindow) {
        const px0 = bx + bw * max(0, e.parryWindow.start / span)
        const px1 = bx + bw * min(1, e.parryWindow.end / span)
        ctx.fillStyle = e.parryEligible ? '#ffe066' : 'rgba(255,230,102,0.85)'
        ctx.fillRect(px0, by - 1, max(2, px1 - px0), bh + 2)
      }
      // Active strike phases
      for (const ph of e.strikePhases) {
        const sx0 = bx + bw * max(0, ph.start / span)
        const sx1 = bx + bw * min(1, (ph.end + 1) / span)
        ctx.fillStyle = '#ff2e43'
        ctx.fillRect(sx0, by, max(2, sx1 - sx0), bh)
      }
      // Playhead
      const headX = bx + bw * min(1, e.age / span)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(headX - 1, by - 2, max(2, 2 * this.dpr), bh + 4)
    }

    ctx.restore()
  }
}
