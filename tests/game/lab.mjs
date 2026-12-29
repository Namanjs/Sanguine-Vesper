import assert from 'node:assert/strict'
import { haunt } from '../../src/render/vestments.js'
import { Hunt, blank } from '../../src/game/hunt.js'
import { CombatLab, LAB_ACTORS, LAB_WEAPONS, LAB_SCENARIOS } from '../../src/game/lab.js'

// 1. Regression: src/render/vestments.js haunt() must not throw ReferenceError: PI is not defined
// during boss transformation (boss.act === 'change') for all 3 bosses.
{
  const noop = () => {}
  const makeMock = () => ({
    style() { return this },
    line: noop, ellipse: noop, tri: noop, rect: noop, circle: noop,
    band: noop, star: noop, ring: noop, veilStyle() { return this }, veilRect: noop
  })
  const r = { batch: makeMock(), fx: makeMock() }
  for (const type of ['cleric', 'valen', 'malakor']) {
    const g = new Hunt(blank(), noop, noop)
    const boss = g.enemies.find(e => e.type === type)
    assert.ok(boss, `Boss ${type} exists`)
    boss.awake = true
    boss.act = 'change'
    boss.age = 39
    boss.span = 78
    boss.phase = 2
    g.zone = type === 'cleric' ? 2 : type === 'valen' ? 3 : 4
    assert.doesNotThrow(
      () => haunt(r, g, 120, boss.x - 256, () => true, false),
      `haunt() must render ${type} transformation without throwing PI ReferenceError`
    )
  }
}

// 2. Lab isolation: CombatLab never calls persist/localStorage & covers every enemy/variant/boss/phase
{
  const origLS = globalThis.localStorage
  let lsTouches = 0
  globalThis.localStorage = {
    getItem() { lsTouches++; return null },
    setItem() { lsTouches++ },
    removeItem() { lsTouches++ },
    clear() { lsTouches++ }
  }
  try {
    const lab = new CombatLab({ actorId: 'cleric:p1', attackId: 'sweep' })
    lab.tick({ x: 0, y: 0, action: 'light' })
    lab.runScenario('dodge_fwd')
    assert.equal(lsTouches, 0, 'CombatLab must never touch localStorage')
  } finally {
    globalThis.localStorage = origLS
  }

  // Verify catalog covers all base types, variants, miniboss, and all 3 bosses in both phases
  const ids = new Set(LAB_ACTORS.map(a => a.id))
  for (const req of [
    'torch', 'saw', 'fork', 'rifle', 'rifle_perch', 'dog', 'troll',
    'fork:knight', 'fork:inquisitor', 'dog:crawler', 'torch:cantor', 'dog:gargoyle', 'saw:ambusher',
    'cleric:p1', 'cleric:p2', 'valen:p1', 'valen:p2', 'malakor:p1', 'malakor:p2'
  ]) {
    assert.ok(ids.has(req), `LAB_ACTORS missing ${req}`)
  }
  assert.equal(LAB_WEAPONS.length, 5, 'All 5 weapons available')
}

// 3. Every single scripted attack runs cleanly on real Hunt logic + infinite HP preserves hit reactions
{
  const lab = new CombatLab()
  for (const actor of LAB_ACTORS) {
    for (const atk of actor.attacks) {
      lab.selectActor(actor.id, atk.id, true)
      const startSnap = lab.snapshot()
      assert.equal(startSnap.actor.id, actor.id)
      assert.equal(startSnap.attack.id, atk.id)
      if (atk.transform) {
        assert.equal(startSnap.enemy.act, 'change', `${actor.id}:${atk.id} enters change state`)
      } else {
        assert.equal(startSnap.enemy.act, 'swing', `${actor.id}:${atk.id} enters swing state`)
      }
      // Step through full attack + recovery without throwing
      const steps = (atk.spec.span || 78) + 20
      for (let i = 0; i < steps; i++) lab.tick({ x: 0, y: 0, action: null })
      const endSnap = lab.snapshot()
      assert.ok(endSnap.hero.hp > 0, `${actor.id}:${atk.id} infinite player HP kept hero alive`)
      assert.ok(endSnap.enemy.hp > 0, `${actor.id}:${atk.id} infinite enemy HP kept enemy alive`)
    }
  }

  // Infinite HP must NOT suppress real hit reactions (hurt act, flash, dmg event, hitstop, rally)
  lab.selectActor('torch', 'sweep', true)
  lab.infPlayerHp = true
  lab.infEnemyHp = true
  const baseline = lab.runScenario('idle')
  assert.equal(baseline.outcome, 'hit', 'Torch sweep baseline connects')
  assert.ok(baseline.damageTaken > 0, 'Real damage event emitted under infinite player HP')
  assert.ok(baseline.events.includes('wound'), 'Real wound reaction emitted')
  assert.ok(baseline.maxFreeze > 0, 'Real hitstop freeze triggered')

  // Verify lethal hit under infinite HP still triggers hurt reaction & never leaves hero dead
  lab.selectActor('cleric:p1', 'slam', true)
  lab.game.h.hp = 10
  lab.game.h.ifr = 0
  lab.tick({ x: 0, y: 0, action: null })
  // Force a lethal hurt directly while infPlayerHp=true
  lab.game.h.hp = 10
  lab.game.hurt(40, -1, false, 32, lab.enemy)
  assert.equal(lab.game.h.hp, 0, 'Real hurt reduces HP to 0 during hit')
  // Next lab tick restores HP and converts dead -> hurt reaction
  lab.tick({ x: 0, y: 0, action: null })
  assert.ok(lab.game.h.hp > 0 && lab.game.h.act !== 'dead', 'Infinite HP recovers lethal blow into non-dead state')
}

// 4. Instant all 5 weapons & both forms, no silent runScenario overrides, plus explicit opt-in presets
{
  const lab = new CombatLab({ actorId: 'torch', attackId: 'sweep' })
  for (let w = 0; w < 5; w++) {
    for (const ext of [false, true]) {
      lab.setWeapon(w, ext)
      const s = lab.snapshot()
      assert.equal(s.hero.wpn, w)
      assert.equal(s.hero.ext, ext)
      assert.equal(lab.wpn, w)
      assert.equal(lab.ext, ext)
    }
  }
  // Currently equipped: Twin Blades (Split 2H) (wpn=4, ext=true)
  const dodge = lab.runScenario('dodge_fwd')
  const deflect = lab.runScenario('deflect')
  const block = lab.runScenario('block')
  const parryNoOpt = lab.runScenario('parry')
  const parryPreset = lab.runScenario('parry', { usePreset: true })

  assert.equal(dodge.outcome, 'clean_evade', `Expected dodge_fwd clean_evade vs torch sweep, got ${dodge.outcome}`)
  assert.equal(dodge.weapon, 'Twin Blades (Split 2H)')
  assert.equal(dodge.loadoutOverridden, false)

  assert.equal(deflect.outcome, 'deflected', `Expected deflect vs torch sweep on Split 2H, got ${deflect.outcome}`)
  assert.equal(deflect.weapon, 'Twin Blades (Split 2H)', 'deflect must preserve equipped 2H weapon instead of overriding to Reliquary')
  assert.equal(deflect.loadoutOverridden, false)
  assert.equal(deflect.stanceCompatible, true)

  assert.equal(block.outcome, 'blocked', `Expected block vs torch sweep on Split 2H, got ${block.outcome}`)
  assert.equal(block.weapon, 'Twin Blades (Split 2H)', 'block must preserve equipped 2H weapon instead of overriding to Reliquary')
  assert.equal(block.loadoutOverridden, false)
  assert.equal(block.stanceCompatible, true)

  assert.equal(parryNoOpt.outcome, 'incompatible', 'parry on 2H without opt-in must not silently switch to 1H')
  assert.equal(parryNoOpt.weapon, 'Twin Blades (Split 2H)')
  assert.equal(parryNoOpt.wpn, 4)
  assert.equal(parryNoOpt.ext, true)
  assert.equal(parryNoOpt.loadoutOverridden, false)
  assert.equal(parryNoOpt.overrideReason, null)
  assert.equal(parryNoOpt.stanceCompatible, false)
  assert.equal(parryNoOpt.requiredStance, '1H')
  assert.equal(parryNoOpt.actualStance, '2H')

  assert.equal(parryPreset.outcome, 'parried', `Expected opt-in preset parry vs torch sweep, got ${parryPreset.outcome}`)
  assert.equal(parryPreset.weapon, 'Saw Cleaver (Folded)')
  assert.equal(parryPreset.equippedWeapon, 'Twin Blades (Split 2H)')
  assert.equal(parryPreset.loadoutOverridden, true)
  assert.equal(parryPreset.overrideReason, 'preset')
  assert.equal(parryPreset.stanceCompatible, true)
  assert.equal(lab.wpn, 4, 'Equipped weapon restored after opt-in preset runScenario')
  assert.equal(lab.ext, true, 'Equipped form restored after opt-in preset runScenario')

  // Equip 1H Saw Cleaver Folded: parry works natively; block/deflect require opt-in preset or explicit 2H loadout
  lab.setWeapon(0, false)
  const parry1h = lab.runScenario('parry')
  const block1hNoOpt = lab.runScenario('block')
  const deflect1hNoOpt = lab.runScenario('deflect')
  const block1hPreset = lab.runScenario('block', { usePreset: true })
  const deflectExplicit = lab.runScenario('deflect', { wpn: 3, ext: true })

  assert.equal(parry1h.outcome, 'parried')
  assert.equal(parry1h.weapon, 'Saw Cleaver (Folded)')
  assert.equal(parry1h.loadoutOverridden, false)

  assert.equal(block1hNoOpt.outcome, 'incompatible')
  assert.equal(block1hNoOpt.weapon, 'Saw Cleaver (Folded)')
  assert.equal(block1hNoOpt.loadoutOverridden, false)
  assert.equal(block1hNoOpt.stanceCompatible, false)
  assert.equal(block1hNoOpt.requiredStance, '2H')
  assert.equal(block1hNoOpt.actualStance, '1H')

  assert.equal(deflect1hNoOpt.outcome, 'incompatible')
  assert.equal(deflect1hNoOpt.weapon, 'Saw Cleaver (Folded)')
  assert.equal(deflect1hNoOpt.loadoutOverridden, false)

  assert.equal(block1hPreset.outcome, 'blocked')
  assert.equal(block1hPreset.weapon, 'Greatblade (Reliquary 2H)')
  assert.equal(block1hPreset.loadoutOverridden, true)
  assert.equal(block1hPreset.overrideReason, 'preset')

  assert.equal(deflectExplicit.outcome, 'deflected')
  assert.equal(deflectExplicit.weapon, 'Church Hammer (Kirk 2H)')
  assert.equal(deflectExplicit.loadoutOverridden, true)
  assert.equal(deflectExplicit.overrideReason, 'explicit')
  assert.equal(lab.wpn, 0)
  assert.equal(lab.ext, false)

  assert.ok(LAB_SCENARIOS.length >= 10)
  for (const sc of LAB_SCENARIOS) {
    assert.ok(!/switches to/i.test(sc.desc), `Scenario ${sc.id} desc should reflect non-overriding default: ${sc.desc}`)
  }

  // Phase 1 boss must stay in Phase 1 under infinite enemy HP even after heavy hits
  lab.selectActor('cleric:p1', 'sweep', true)
  lab.game.hit(lab.enemy, 500, 5, 0, 'melee')
  lab.tick({ x: 0, y: 0, action: null })
  assert.equal(lab.enemy.phase, 1, 'Cleric P1 must not accidentally flip to P2 under infEnemyHp')
  assert.equal(lab.enemy.hp, lab.enemy.max)
  assert.ok(!lab.eventLog.some(ev => ev.type === 'roar' || ev.type === 'thunder'), 'Cleric P1 must not emit bogus P2 transform events under infEnemyHp')
}

// 5. Keyboard weapon/form selection stays synchronized with lab.wpn/ext across Reset, Repeat, Auto
{
  const lab = new CombatLab({ actorId: 'torch', attackId: 'sweep' })
  assert.equal(lab.wpn, 0)
  assert.equal(lab.ext, false)

  // Keyboard weapon switch (Digit7 -> wpn4)
  lab.tick({ x: 0, y: 0, action: 'wpn4' })
  assert.equal(lab.wpn, 4, 'lab.wpn syncs immediately after keyboard wpn4')
  assert.equal(lab.ext, false, 'lab.ext syncs immediately after keyboard wpn4')
  assert.equal(lab.game.h.wpn, 4)

  // Wait past shift animation (10 ticks) and morph via KeyE (morph)
  for (let i = 0; i < 12; i++) lab.tick({ x: 0, y: 0, action: null })
  lab.tick({ x: 0, y: 0, action: 'morph' })
  assert.equal(lab.wpn, 4)
  assert.equal(lab.ext, true, 'lab.ext syncs immediately after keyboard morph')
  assert.equal(lab.game.h.ext, true)

  // Reset Dist (reset(false)) must preserve keyboard-selected weapon & form
  lab.reset(false)
  assert.equal(lab.wpn, 4, 'reset(false) preserves keyboard wpn')
  assert.equal(lab.ext, true, 'reset(false) preserves keyboard ext')
  assert.equal(lab.game.h.wpn, 4)
  assert.equal(lab.game.h.ext, true)

  // Repeat (reset(true)) must preserve keyboard-selected weapon & form
  lab.reset(true)
  assert.equal(lab.wpn, 4, 'reset(true) preserves keyboard wpn')
  assert.equal(lab.ext, true, 'reset(true) preserves keyboard ext')
  assert.equal(lab.game.h.wpn, 4)
  assert.equal(lab.game.h.ext, true)

  // Auto-repeat must preserve keyboard-selected weapon & form
  lab.autoRepeat = true
  lab.repeatGap = 4
  for (let i = 0; i < 90; i++) lab.tick({ x: 0, y: 0, action: null })
  assert.equal(lab.wpn, 4, 'autoRepeat preserves keyboard wpn')
  assert.equal(lab.ext, true, 'autoRepeat preserves keyboard ext')
  assert.equal(lab.game.h.wpn, 4)
  assert.equal(lab.game.h.ext, true)
  lab.autoRepeat = false

  // Buffered keyboard swap during swing recovery syncs when consumed and persists across reset
  lab.reset(false)
  lab.tick({ x: 0, y: 0, action: 'light' })
  for (let i = 0; i < 16; i++) lab.tick({ x: 0, y: 0, action: null })
  lab.tick({ x: 0, y: 0, action: 'wpn3' })
  for (let i = 0; i < 12; i++) lab.tick({ x: 0, y: 0, action: null })
  assert.equal(lab.wpn, 3, 'Buffered keyboard wpn3 syncs to lab.wpn on consumption')
  assert.equal(lab.ext, false)
  lab.reset(true)
  assert.equal(lab.wpn, 3)
  assert.equal(lab.game.h.wpn, 3)
}

// 6. Infinite enemy HP preserves real kneel, stagger, armored resist, and visceral reaction (no dead->idle snap);
//    Finite enemy HP preserves real lethal kill and dead state.
{
  const lab = new CombatLab({ actorId: 'torch', attackId: 'sweep', distance: 42, wpn: 3, ext: true, infEnemyHp: true })
  lab.reset(false)

  // 6a. Lethal Charged Heavy (Kirk 2H ~151+ dmg vs 74 HP torch) under infEnemyHp=true must kneel, not dead->idle
  lab.tick({ x: 0, y: 0, action: 'heavy', holdHeavy: true })
  for (let i = 0; i < 25; i++) lab.tick({ x: 0, y: 0, action: null, holdHeavy: true })
  assert.ok(lab.eventLog.some(ev => ev.type === 'chargeReady'), 'Charged heavy reaches chime')
  for (let i = 0; i < 35; i++) {
    lab.tick({ x: 0, y: 0, action: null, holdHeavy: false })
    if (lab.enemy.act === 'kneel') break
  }
  const chargeDmg = lab.eventLog.filter(ev => ev.type === 'dmg' && !ev.player).reduce((s, e) => s + e.n, 0)
  assert.ok(chargeDmg > lab.enemy.max, `Charged heavy dealt lethal-class damage (${chargeDmg} > ${lab.enemy.max})`)
  assert.equal(lab.enemy.act, 'kneel', 'Lethal charged heavy under infEnemyHp enters real kneel instead of dead->idle')
  assert.ok(lab.eventLog.some(ev => ev.type === 'break'), 'Posture break event emitted on lethal charged heavy')
  assert.ok(!lab.eventLog.some(ev => ev.type === 'kill'), 'No bogus kill event under infEnemyHp')
  assert.equal(lab.enemy.hp, lab.enemy.max)

  // 6b. Follow-up lethal Visceral Execution (155 dmg vs 74 HP torch) under infEnemyHp=true preserves enemy hurt reaction
  // Finish hero swing recovery while enemy stays kneeling
  for (let i = 0; i < 40 && lab.game.h.act !== 'idle'; i++) lab.tick({ x: 0, y: 0, action: null })
  assert.equal(lab.enemy.act, 'kneel', 'Torch remains kneeling when hero becomes actionable')
  // Step into visceral range if needed
  for (let i = 0; i < 20 && !lab.game.visceralTarget(); i++) lab.tick({ x: 1, y: 0, action: null })
  assert.ok(lab.game.visceralTarget(), 'Kneeling torch is a valid visceral target')
  lab.eventLog = []
  lab.tick({ x: 0, y: 0, action: 'light' })
  assert.equal(lab.game.h.act, 'execute', 'Hero begins visceral execution')
  let sawExecuteHit = false
  let enemyActRightAfterHit = null
  let enemyActMidWithdraw = null
  for (let i = 0; i < 90; i++) {
    lab.tick({ x: 0, y: 0, action: null })
    if (!sawExecuteHit && lab.eventLog.some(ev => ev.type === 'crunch')) {
      sawExecuteHit = true
      enemyActRightAfterHit = lab.enemy.act
    }
    if (lab.game.h.act === 'execute' && lab.game.h.age === 34) {
      enemyActMidWithdraw = lab.enemy.act
    }
    if (sawExecuteHit && lab.game.h.act === 'idle') break
  }
  assert.ok(sawExecuteHit, 'Visceral execution connected and emitted crunch')
  assert.equal(enemyActRightAfterHit, 'hurt', 'Visceral hit under infEnemyHp puts enemy in real hurt reaction, not dead->idle')
  assert.equal(enemyActMidWithdraw, 'hurt', 'Enemy stays in hurt reaction through visceral withdrawal')
  assert.ok(!lab.eventLog.some(ev => ev.type === 'kill'), 'Visceral under infEnemyHp does not emit bogus kill')
  assert.equal(lab.enemy.hp, lab.enemy.max)

  // 6c. Lethal tap heavy (125 dmg vs 74 HP torch) under infEnemyHp=true preserves real stagger/hurt reaction
  lab.reset(false)
  lab.tick({ x: 0, y: 0, action: 'heavy', holdHeavy: false })
  let sawStagger = false
  let staggerAct = null
  for (let i = 0; i < 45; i++) {
    lab.tick({ x: 0, y: 0, action: null })
    if (lab.eventLog.some(ev => ev.type === 'stagger')) {
      sawStagger = true
      staggerAct = lab.enemy.act
      break
    }
  }
  assert.ok(sawStagger, 'Lethal tap heavy under infEnemyHp emits real stagger')
  assert.equal(staggerAct, 'hurt', 'Staggered enemy enters hurt state instead of dead->idle')
  assert.ok(!lab.eventLog.some(ev => ev.type === 'kill'))

  // 6d. Lethal damage into armored enemy swing under infEnemyHp=true preserves armored resist & swing
  lab.selectActor('saw', 'cleave', true)
  lab.setWeapon(3, true)
  // Advance saw into armored window (age >= 6, wind = 42) then deal lethal melee damage directly via Hunt.hit
  for (let i = 0; i < 12; i++) lab.tick({ x: 0, y: 0, action: null })
  assert.equal(lab.enemy.act, 'swing')
  lab.game.hit(lab.enemy, 150, 8, 90, 'melee')
  assert.equal(lab.enemy.act, 'swing', 'Armored enemy continues swing after lethal-class hit under infEnemyHp')
  assert.ok(lab.eventLog.some(ev => ev.type === 'resist'), 'Armored resist emitted instead of death')
  assert.ok(!lab.eventLog.some(ev => ev.type === 'kill'))

  // 6e. Finite enemy HP (infEnemyHp=false) preserves real lethal kill and never snaps dead->idle
  lab.selectActor('torch', 'sweep', true)
  lab.infEnemyHp = false
  lab.reset(false)
  lab.game.hit(lab.enemy, 155, 8, 0, 'execute')
  assert.equal(lab.enemy.hp, 0, 'Finite enemy HP drops to 0 on lethal hit')
  assert.equal(lab.enemy.act, 'dead', 'Finite enemy HP enters dead state')
  assert.ok(lab.eventLog.some(ev => ev.type === 'kill'), 'Finite enemy HP emits kill event')
  for (let i = 0; i < 60; i++) lab.tick({ x: 0, y: 0, action: null })
  assert.equal(lab.enemy.act, 'dead', 'Finite lethal kill remains dead and never resets dead->idle')
  assert.equal(lab.enemy.hp, 0)
}

// 7. Input buffer & consumption tracking + snapshot geometry matches real boxes
{
  const lab = new CombatLab({ actorId: 'malakor:p2', attackId: 'flail' })
  lab.tick({ x: 1, y: 0, action: 'step' })
  const snap = lab.snapshot()
  assert.ok(snap.hero.box && snap.enemy.box, 'Snapshot exposes hero & enemy collision boxes')
  assert.ok(snap.input.lastConsumed && snap.input.lastConsumed.name === 'step', 'Consumed input recorded')
  assert.equal(snap.input.lastConsumed.latencyTicks, 0, 'Immediate action consumes with 0 tick latency')
  // Buffered input during swing recovery
  lab.reset(false)
  lab.tick({ x: 0, y: 0, action: 'light' })
  lab.tick({ x: 1, y: 0, action: 'step' })
  const bufSnap = lab.snapshot()
  assert.ok(bufSnap.input.pending && bufSnap.input.pending.name === 'step', 'Buffered input visible in snapshot')
}

console.log('lab.mjs: all assertions passed')
