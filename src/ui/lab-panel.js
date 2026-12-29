// Compact collapsible control panel for ?lab=1 mode.
// Strictly isolated from normal game UI and localStorage.
import { weaponStance } from '../game/hunt.js'
import { LAB_ACTORS, LAB_WEAPONS, LAB_SCENARIOS } from '../game/lab.js'

const STYLES = `
#lab-panel {
  position: absolute; top: 8px; right: 8px; z-index: 6;
  width: min(264px, 42%); max-height: calc(100% - 16px); overflow-y: auto;
  background: rgba(10, 9, 16, 0.96);
  border: 1px solid rgba(206, 165, 104, 0.65);
  border-radius: 3px;
  color: #f3e6cf;
  font: 11px/1.35 ui-monospace, SFMono-Regular, Menlo, monospace;
  padding: 6px 8px;
  pointer-events: auto;
  box-shadow: 0 4px 18px rgba(0,0,0,0.6);
}
#lab-panel.collapsed { width: auto; padding: 4px 8px; }
#lab-panel.collapsed .lab-body { display: none; }
#lab-panel header { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 4px; }
#lab-panel.collapsed header { margin-bottom: 0; }
#lab-panel header b { color: #ffe08a; letter-spacing: 0.08em; font-size: 11px; }
#lab-panel label { display: block; color: #c9b592; font-size: 11px; margin-top: 5px; }
#lab-panel select, #lab-panel input[type=range], #lab-panel input[type=number] {
  width: 100%; background: #191522; color: #f3e6cf;
  border: 1px solid #6e5940; font: inherit; padding: 2px 3px; border-radius: 2px;
}
#lab-panel .lab-row { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px; }
#lab-panel button {
  background: #231d2d; color: #f3e6cf; border: 1px solid #7c6244;
  font: 11px/1.2 ui-monospace, monospace; padding: 5px 6px; border-radius: 2px; cursor: pointer;
}
#lab-panel header b { font: 15px Vesper, serif; text-transform: uppercase; color: #efcf94; }
#lab-panel header button { min-width: 26px; }
#lab-panel :focus-visible { outline: 2px solid #ffda91; outline-offset: 1px; }
#lab-panel input { accent-color: #d7aa67; }
#lab-panel .lab-row button { flex: 1 0 auto; }
#lab-panel button:disabled { opacity: .46; cursor: default; }
#lab-panel button:enabled:hover { background: #342942; border-color: #e4be7e; }
#lab-panel button.active { background: #6b2434; border-color: #ffe08a; color: #fff2cc; }
#lab-panel .lab-chk { display: flex; align-items: center; gap: 4px; font-size: 11px; color: #dfd0b8; margin-top: 3px; cursor: pointer; }
#lab-panel .lab-chk input { margin: 0; }
#lab-panel .lab-res {
  margin-top: 5px; padding: 4px 5px; background: #14111c;
  border: 1px solid #4e3f2f; font-size: 11px; white-space: pre-wrap; color: #c8e7ff;
}
#lab-panel .lab-sec { border-top: 1px solid rgba(206,165,104,0.25); margin-top: 6px; padding-top: 4px; }
`

export class LabPanel {
  constructor(stageEl, lab, hooks) {
    this.lab = lab
    this.hooks = hooks
    if (!document.getElementById('lab-panel-style')) {
      const style = document.createElement('style')
      style.id = 'lab-panel-style'
      style.textContent = STYLES
      document.head.appendChild(style)
    }
    this.el = document.createElement('aside')
    this.el.id = 'lab-panel'
    this._render()
    this.sync()
    this.collapse(stageEl.clientWidth < 860)
    this.el.addEventListener('click', event => {
      if (event.detail && event.target.closest('button')) event.target.blur()
    })
    stageEl.appendChild(this.el)
  }

  collapse(collapsed) {
    this.el.classList.toggle('collapsed', collapsed)
    const btn = this.el.querySelector('[data-act="toggle"]')
    btn.textContent = collapsed ? '+' : '−'
    btn.setAttribute('aria-expanded', String(!collapsed))
  }

  dispose() {
    this.el.remove()
  }

  _actorOptionsHtml() {
    const groups = {}
    for (const a of LAB_ACTORS) (groups[a.group] ||= []).push(a)
    return Object.entries(groups).map(([g, list]) =>
      `<optgroup label="${g}">${list.map(a =>
        `<option value="${a.id}" ${a.id === this.lab.actor.id ? 'selected' : ''}>${a.name}</option>`
      ).join('')}</optgroup>`
    ).join('')
  }

  _attackOptionsHtml() {
    return this.lab.actor.attacks.map(a => {
      const tags = [a.transform ? 'TRANS' : '', a.spec.parryable ? 'P' : 'NP', a.spec.armor ? 'ARM' : '', a.special ? 'SP' : ''].filter(Boolean).join('/')
      return `<option value="${a.id}" ${a.id === this.lab.attack.id ? 'selected' : ''}>${a.label} [${tags}]</option>`
    }).join('')
  }

  _render() {
    const l = this.lab
    this.el.innerHTML = `
      <header>
        <b>Combat Lab</b>
        <button data-act="toggle" title="Toggle controls · F2 to focus" aria-expanded="true">−</button>
      </header>
      <div class="lab-body">
        <label>Opponent and phase</label>
        <select data-bind="actor">${this._actorOptionsHtml()}</select>

        <label>Attack</label>
        <select data-bind="attack">${this._attackOptionsHtml()}</select>

        <label>Distance: <span data-out="dist">${l.distance}</span>px</label>
        <input data-bind="dist" type="range" min="16" max="200" step="1" value="${l.distance}">

        <div class="lab-row">
          <button data-act="repeat">Repeat</button>
          <button data-act="reset">Reset</button>
          <button data-act="auto" class="${l.autoRepeat ? 'active' : ''}">Auto</button>
        </div>

        <div class="lab-sec">
          <label>Playback</label>
          <div class="lab-row">
            <button data-act="pause" class="${l.paused ? 'active' : ''}">${l.paused ? 'Play' : 'Pause'}</button>
            <button data-act="step">+1 Frame</button>
            <button data-act="spd:1" class="${l.timeScale === 1 ? 'active' : ''}">1x</button>
            <button data-act="spd:0.5" class="${l.timeScale === 0.5 ? 'active' : ''}">0.5x</button>
            <button data-act="spd:0.25" class="${l.timeScale === 0.25 ? 'active' : ''}">0.25x</button>
          </div>
          <label class="lab-chk"><input type="checkbox" data-bind="overlay" ${l.showOverlay ? 'checked' : ''}> Hitbox &amp; Frame Overlay</label>
          <label class="lab-chk"><input type="checkbox" data-bind="infP" ${l.infPlayerHp ? 'checked' : ''}> Infinite Player HP (real hits)</label>
          <label class="lab-chk"><input type="checkbox" data-bind="infE" ${l.infEnemyHp ? 'checked' : ''}> Infinite Enemy HP (real hits)</label>
        </div>

        <div class="lab-sec">
          <label>Weapon and form</label>
          <div class="lab-row">
            ${LAB_WEAPONS.map(w => `<button data-act="wpn:${w.id}" class="${l.wpn === w.id ? 'active' : ''}" title="${w.name}">${[1,2,5,6,7][w.id]}</button>`).join('')}
            <button data-act="form" class="${l.ext ? 'active' : ''}">${LAB_WEAPONS[l.wpn].forms[l.ext ? 1 : 0]}</button>
          </div>
        </div>

        <div class="lab-sec">
          <label>Response to selected attack</label>
          <div class="lab-row">
            ${LAB_SCENARIOS.map(s => {
              const short = { idle: 'Idle', dodge_fwd: 'Dodge→', dodge_back: '←Back', block: 'Block', deflect: 'Deflect', jump: 'Jump', crouch: 'Crouch', parry: 'Parry', attack_light: 'Light', attack_heavy: 'Heavy' }[s.id] || s.id
              return `<button data-act="sc:${s.id}" title="${s.desc}">${short}</button>`
            }).join('')}
          </div>
          <div class="lab-res" data-out="res">Choose a response to test the current stance.</div>
        </div>
      </div>
    `
    for (const control of this.el.querySelectorAll('select, input[type=range]')) {
      control.id = 'lab-' + control.dataset.bind
      control.previousElementSibling.htmlFor = control.id
    }
    this.el.querySelector('[data-bind="actor"]').addEventListener('change', e => {
      l.selectActor(e.target.value, null, true)
      this.hooks.onWorldSync()
      this.sync()
    })
    this.el.querySelector('[data-bind="attack"]').addEventListener('change', e => {
      l.selectAttack(e.target.value, true, true)
      this.hooks.onWorldSync()
      this.sync()
    })
    this.el.querySelector('[data-bind="dist"]').addEventListener('input', e => {
      l.setDistance(Number(e.target.value))
      this.el.querySelector('[data-out="dist"]').textContent = String(l.distance)
      this.hooks.onWorldSync()
    })
    this.el.querySelector('[data-bind="overlay"]').addEventListener('change', e => {
      this.hooks.setOverlay(e.target.checked)
    })
    this.el.querySelector('[data-bind="infP"]').addEventListener('change', e => { l.infPlayerHp = e.target.checked })
    this.el.querySelector('[data-bind="infE"]').addEventListener('change', e => { l.infEnemyHp = e.target.checked })

    this.el.addEventListener('click', e => {
      const btn = e.target.closest('button[data-act]')
      if (!btn) return
      const act = btn.dataset.act
      if (act === 'toggle') {
        this.collapse(!this.el.classList.contains('collapsed'))
        return
      }
      if (act === 'repeat') { l.reset(true); this.hooks.onWorldSync() }
      else if (act === 'reset') { l.reset(false); this.hooks.onWorldSync() }
      else if (act === 'auto') { l.autoRepeat = !l.autoRepeat }
      else if (act === 'pause') { l.paused = !l.paused }
      else if (act === 'step') { l.paused = true; this.hooks.stepOnce() }
      else if (act.startsWith('spd:')) { l.timeScale = Number(act.slice(4)); l.paused = false }
      else if (act.startsWith('wpn:')) { l.setWeapon(Number(act.slice(4)), false) }
      else if (act === 'form') { l.setWeapon(l.wpn, !l.ext) }
      else if (act.startsWith('sc:')) {
        const res = l.runScenario(act.slice(3), { infPlayerHp: l.infPlayerHp, infEnemyHp: l.infEnemyHp })
        this.el.querySelector('[data-out="res"]').textContent =
          `${res.weapon}\n${res.scenario} (lead ${res.lead}t, ${res.distance}px)\n` +
          `outcome: ${res.outcome} | taken: ${res.damageTaken} | dealt: ${res.damageDealt}\n` +
          `hit@t${res.hitTick ?? '—'} act@t${res.firstActiveTick ?? '—'} freeze:${res.maxFreeze}f lat:${res.inputLatencyTicks ?? '—'}t`
        this.hooks.onWorldSync()
      }
      this.sync()
    })
  }

  sync() {
    const l = this.lab
    this.syncWeapon()
    const actorSel = this.el.querySelector('[data-bind="actor"]')
    if (actorSel && actorSel.value !== l.actor.id) actorSel.value = l.actor.id
    const atkSel = this.el.querySelector('[data-bind="attack"]')
    if (atkSel) {
      const html = this._attackOptionsHtml()
      if (atkSel._html !== html) { atkSel.innerHTML = html; atkSel._html = html }
      atkSel.value = l.attack.id
    }
    const distIn = this.el.querySelector('[data-bind="dist"]')
    if (distIn) distIn.value = String(l.distance)
    const distOut = this.el.querySelector('[data-out="dist"]')
    if (distOut) distOut.textContent = String(l.distance)

    this.el.querySelector('[data-act="pause"]')?.classList.toggle('active', l.paused)
    const pb = this.el.querySelector('[data-act="pause"]')
    if (pb) pb.textContent = l.paused ? 'Play' : 'Pause'
    this.el.querySelector('[data-act="auto"]')?.classList.toggle('active', l.autoRepeat)
    for (const s of [1, 0.5, 0.25]) {
      this.el.querySelector(`[data-act="spd:${s}"]`)?.classList.toggle('active', l.timeScale === s)
    }
    const ov = this.el.querySelector('[data-bind="overlay"]')
    if (ov) ov.checked = l.showOverlay
    const ip = this.el.querySelector('[data-bind="infP"]')
    if (ip) ip.checked = l.infPlayerHp
    const ie = this.el.querySelector('[data-bind="infE"]')
    if (ie) ie.checked = l.infEnemyHp
  }

  syncWeapon() {
    const { wpn, ext } = this.lab
    if (this.lastWeapon === wpn && this.lastForm === ext) return
    this.lastWeapon = wpn
    this.lastForm = ext
    for (const w of LAB_WEAPONS) {
      const btn = this.el.querySelector(`[data-act="wpn:${w.id}"]`)
      btn.classList.toggle('active', wpn === w.id)
      btn.setAttribute('aria-pressed', String(wpn === w.id))
    }
    const form = this.el.querySelector('[data-act="form"]')
    form.classList.toggle('active', ext)
    form.textContent = LAB_WEAPONS[wpn].forms[ext ? 1 : 0]
    form.title = LAB_WEAPONS[wpn].name + ' · Switch form'
    const guard = weaponStance(wpn, ext).twoHand
    for (const id of ['parry', 'block', 'deflect']) {
      const btn = this.el.querySelector(`[data-act="sc:${id}"]`)
      btn.disabled = id === 'parry' ? guard : !guard
      btn.title = btn.disabled ? (guard ? 'Requires a pistol stance' : 'Requires a two-handed stance') : LAB_SCENARIOS.find(s => s.id === id).desc
    }
  }
}
