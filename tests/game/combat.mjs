import { Hunt, blank, stats, perches, platforms, shortcuts, weaponStance, ARTS, ARMORS, MAX_FORGE, RUNES, bossRank } from '../../src/game/hunt.js'
import { Stage } from '../../src/render/stage.js'
import { BossMotion } from '../../src/animation/boss-motion.js'
import { Cathedral } from '../../src/audio/audio.js'
import { createEvents } from '../../engine/core/events.js'
import assert from 'node:assert/strict'
import { pilot } from '../../src/game/pilot.js'

const init = () => {
  let events = [], saves = []
  const g = new Hunt(blank(), e => events.push(e.type), p => saves.push(structuredClone(p)))
  const tick = (n = 1, action = null, x = 0, y = 0) => {
    for (let i = 0; i < n; i++) g.tick({ x, y, action: i === 0 ? action : null })
  }
  const until = (ok, max = 500) => { while (!ok() && max-- > 0) tick(); assert.ok(ok()) }
  return { g, h: g.h, tick, until, events, saves }
}

// 1. Core combat, mid-swing transform lunge, recovery dodge-cancel, backstep & stamina exhaustion
{
  const { h, g, tick, until, events } = init()
  tick(1, 'light'); tick(2, 'step'); assert.equal(h.act, 'swing')
  tick(5); assert.equal(h.act, 'swing')
  tick(1, 'morph'); assert.equal(h.attack.morph, true); assert.equal(h.ext, true)
  assert.ok(events.includes('shing'))
  // Late-recovery dodge cancel works cleanly
  until(() => h.age >= h.span - 5)
  tick(1, 'step', 1); assert.equal(h.act, 'step', 'late recovery dodge cancel works')
  assert.equal(h.backstep, false)
  const position = h.x
  g.hurt(21, 1); assert.equal(h.hp, 100)
  tick(22); assert.ok(h.x - position > 45); assert.equal(h.stepIfr, 0)
  // Backstep keeps facing forward while hopping backward
  const preBack = h.x; h.d = 1
  tick(1, 'step', 0); assert.equal(h.act, 'step'); assert.equal(h.backstep, true); assert.equal(h.d, 1)
  tick(16); assert.ok(h.x < preBack - 25); assert.equal(h.d, 1)
  // Stamina gating: tiny-positive stamina cannot exploit dodge; exact cost required
  const stepNeed = weaponStance(h.wpn, h.ext).stepCost
  h.sp = 5; h.wait = 30; tick(1, 'step', 1); assert.equal(h.act, 'idle'); assert.equal(h.sp, 5)
  h.sp = stepNeed; tick(1, 'step', 1); assert.equal(h.act, 'step'); assert.equal(h.sp, 0)
  // Calm morph after whiffing (without landing a hit) cleanly shifts form instead of accidental lunge!
  until(() => h.act === 'idle' && h.sp > 40)
  tick(1, 'light'); until(() => h.act === 'idle')
  const extBefore = h.ext
  tick(1, 'morph'); assert.equal(h.act, 'shift'); assert.equal(h.ext, !extBefore)
}

// 2. Verticality: Jump, Crouch/Duck under bullets, Dashing INTO bullets takes damage, Perch landing
{
  const { h, g, tick, until } = init()
  // Jump rises cleanly and lands with gravity
  tick(1, 'jump'); assert.ok(h.offset > 0 && h.vy > 0)
  let peak = 0; for (let i = 0; i < 45; i++) { tick(); peak = Math.max(peak, h.offset) }
  assert.ok(peak > 45, 'jump reaches meaningful height to clear bullets & shockwaves')
  assert.equal(h.offset, 0)

  // Crouch ducks cleanly under a chest-level enemy bullet (y=200 vs duck top=210)
  g.enemies = []; h.x = 400; h.hp = 100; h.ifr = 0; h.stepIfr = 0
  g.darts.push({ x: 470, y: 200, vx: -6, vy: 0, life: 40, dmg: 18 })
  for (let i = 0; i < 20; i++) tick(1, null, 0, 1)
  assert.equal(h.crouch, true)
  assert.equal(h.hp, 100, 'ducking avoids chest-high gunfire')

  // Standing in the same chest-level bullet hits the Hunter
  g.darts.push({ x: 470, y: 200, vx: -6, vy: 0, life: 40, dmg: 18 })
  for (let i = 0; i < 20; i++) tick(1, null, 0, 0)
  assert.equal(h.hp, 82, 'standing takes bullet hit')

  // Dashing INTO an oncoming bullet bypasses quickstep i-frames and deals damage!
  until(() => h.act === 'idle' && h.ifr === 0)
  h.hp = 100; h.x = 400; h.d = 1
  g.darts.push({ x: 432, y: 202, vx: -6, vy: 0, life: 30, dmg: 18 })
  tick(1, 'step', 1); assert.equal(h.act, 'step'); assert.ok(h.stepIfr > 0)
  for (let i = 0; i < 6; i++) tick()
  assert.equal(h.hp, 82, 'dashing directly into a bullet does NOT avoid damage')

  // Jumping over a ground shockwave avoids damage
  until(() => h.act === 'idle' && h.ifr === 0)
  h.hp = 100; h.x = 400
  g.spawnWave(436, 232, -1, 22, 30)
  tick(1, 'jump')
  for (let i = 0; i < 20; i++) tick()
  assert.equal(h.hp, 100, 'jumping clears ground shockwaves')

  // Landing on a rifleman stone perch & dropping through with Down+Jump
  h.x = perches[0].x0 + 18; h.offset = 0; h.vy = 0
  tick(1, 'jump')
  for (let i = 0; i < 30; i++) tick()
  assert.equal(h.offset, 32, 'Hunter lands solidly on top of rifleman stone perch')
  tick(1, 'jump', 0, 1)
  for (let i = 0; i < 25; i++) tick()
  assert.equal(h.offset, 0, 'Down+Jump drops back off stone perch')
}

// 3. Hyper-Armor, Unparryable Attacks, Poise Decay & Cleric Limb-Break cap
{
  const { h, g, tick, until } = init()
  // Troll overhead slam has hyper-armor and is UNPARRYABLE
  const troll = g.enemies.find(e => e.type === 'troll')
  h.y = 384; h.x = troll.x - 45; h.d = 1; troll.awake = true; troll.delay = 0; troll.sequence = 0
  g.act(troll, 'swing', 86, { kind: 'slam', wind: 52, reach: 72, parryable: false, armor: true, low: true, dmg: 34, hit: false })
  troll.age = 46 // inside late windup
  assert.equal(g.parry(troll), false, 'Troll overhead slam is unparryable')
  assert.equal(g.unparryableWarn(troll), true, 'Troll overhead slam shows unparryable warning')
  // Heavy melee strike during armored slam cannot stagger troll out of swing!
  g.hit(troll, 50, 7, 150, 'melee')
  assert.equal(troll.act, 'swing', 'Hyper-armor prevents staggering Troll out of slam')

  // Rifleman musket shot is unparryable & knockback never floats him off his 46px stone perch
  const rifle = g.enemies.find(e => e.type === 'rifle')
  const homeX = rifle.home
  h.y = 232; h.x = rifle.x - 100; h.d = 1; rifle.awake = true
  g.act(rifle, 'swing', 78, { kind: 'shot', wind: 52, reach: 240, parryable: false, armor: false, dmg: 17, hit: false })
  rifle.age = 48
  assert.equal(g.parry(rifle), false, 'Rifleman gunshot cannot be parried')
  // Stagger rifleman repeatedly and confirm he stays strictly on his stone perch
  g.act(rifle, 'idle', 0)
  for (let i = 0; i < 4; i++) { g.hit(rifle, 5, 3, 40, 'melee'); tick(12) }
  assert.ok(Math.abs(rifle.x - homeX) <= 16, 'Rifleman stays clamped on stone perch after knockback')

  // Cannot visceral a kneeling perched rifleman from street level (offset=0 vs 32)
  g.act(rifle, 'kneel', 100); h.x = rifle.x - 10; h.offset = 0; h.d = 1
  assert.equal(g.visceralTarget(), undefined, 'cannot visceral perched rifleman from ground floor')
  h.offset = 32
  assert.equal(g.visceralTarget(), rifle, 'CAN visceral perched rifleman when standing on his perch')

  // Street-level Molotov fire does not burn perched rifleman 32px above
  const rHp = rifle.hp
  g.fires.push({ x: rifle.x, y: 232, life: 162 })
  tick(3)
  assert.equal(rifle.hp, rHp, 'street fire does not burn perched rifleman')

  // Poise decays after poiseTimer expires
  const saw = g.enemies.find(e => e.type === 'saw')
  saw.poise = 20; saw.poiseTimer = 1; saw.awake = false
  tick(20)
  assert.ok(saw.poise < 20, 'poise decays over time')

  // Cleric limb-break caps at 2 breaks and visceral adds 0 limb buildup
  const cleric = g.enemies.find(e => e.type === 'cleric')
  cleric.awake = true; cleric.hp = 820; cleric.max = 820
  g.hit(cleric, 10, 5, 200, 'melee'); assert.equal(cleric.act, 'kneel'); assert.equal(cleric.limbsBroken, 1)
  g.hit(cleric, 100, 8, 0, 'execute'); assert.equal(cleric.limb, 0, 'visceral adds 0 limb buildup')
  g.act(cleric, 'idle', 0)
  g.hit(cleric, 10, 5, 250, 'melee'); assert.equal(cleric.limbsBroken, 2)
  g.act(cleric, 'idle', 0)
  g.hit(cleric, 10, 5, 300, 'melee'); assert.equal(cleric.limbsBroken, 2, 'limb break capped at 2')
}

// 4. Real Pistol Projectile Parry + Visceral + Blood Bullets cap (+5) + Proportional Rally
{
  const { g, h, tick, until, events } = init()
  // Proportional Rally: heavy attack recovers more Rally than folded light
  h.hp = 40; h.rally = 60; h.rallyTime = 240
  const e1 = g.enemies[0]; e1.x = e1.home = h.x + 34; e1.hp = e1.max = 400; e1.speed = 0; e1.delay = 500
  tick(1, 'light'); until(() => e1.hp < 400)
  const lightGain = h.hp - 40
  until(() => h.act === 'idle')
  h.hp = 40; h.rally = 60; h.rallyTime = 240
  tick(1, 'heavy'); until(() => h.hp > 40)
  const heavyGain = h.hp - 40
  assert.ok(heavyGain > lightGain, `Heavy Rally (${heavyGain}) must beat Light Rally (${lightGain})`)

  // Blood bullets capped at +5 temporary blood bullets (never stockpiles to 30!)
  until(() => h.act === 'idle')
  h.hp = 100; g.bullets = 14; g.bloodBullets = 0
  tick(32, 'sacrifice'); assert.equal(g.bloodBullets, 5); assert.equal(g.bullets, 14)
  tick(32, 'sacrifice'); assert.equal(g.bloodBullets, 5, 'cannot stack beyond 5 Blood Bullets')
  // Firing spends Blood Bullets first
  tick(1, 'gun'); assert.equal(g.bloodBullets, 4); assert.equal(g.bullets, 14)

  // Real pistol projectile parries parryable enemy swing (including point-blank & late-star travel grace) and leads to visceral
  until(() => h.act === 'idle')
  const t = g.enemies[0]; t.hp = t.max = 74; t.x = t.home = h.x + 20; t.delay = 0; t.awake = true; t.sequence = 0
  g.act(t, 'swing', 58, { kind: 'sweep', wind: 32, reach: 42, parryable: true, armor: false, dmg: 16, hit: false })
  t.age = 31 // 1 frame before impact (late star reaction!)
  tick(1, 'gun')
  until(() => t.act === 'kneel', 10)
  assert.equal(t.act, 'kneel', 'Point-blank and late-star pistol shot reliably triggers parry kneel')
  assert.ok(events.includes('parry'))
  until(() => h.act === 'idle')
  h.x = t.x - 30
  tick(1, 'light'); assert.equal(h.act, 'execute')
  until(() => t.hp === 0); assert.ok(events.includes('crunch'))
}

// 5. Saw Cleaver serrated beast bonus + Direct Weapon keys (wpn0/wpn1) + Molotov hits Cleric torso
{
  const { g, h, tick, until, events } = init()
  const dog = g.enemies.find(e => e.type === 'dog')
  dog.y = 232; dog.x = dog.home = h.x + 36; dog.hp = dog.max = 300; dog.speed = 0; dog.delay = 500
  // Folded Saw Cleaver deals 22 * 1.25 = 28 vs beasts
  tick(1, 'light'); until(() => dog.hp < 300)
  assert.equal(300 - dog.hp, 28, 'Saw Cleaver gets +25% serrated beast bonus')
  until(() => h.act === 'idle')
  // Direct weapon selection keys (wpn0 stays on 0, wpn1 switches to 1, wpn1 again stays on 1)
  tick(1, 'wpn0'); assert.equal(h.wpn, 0); assert.equal(h.act, 'idle')
  tick(1, 'wpn1'); assert.equal(h.wpn, 1); until(() => h.act === 'idle')
  tick(1, 'wpn1'); assert.equal(h.wpn, 1); assert.equal(h.act, 'idle')

  // Molotov direct hit on Cleric's upper torso (y ~ 150) ignites cleanly
  const cleric = g.enemies.find(e => e.type === 'cleric')
  cleric.awake = true; cleric.x = 2442; cleric.hp = cleric.max = 820
  g.darts.push({ x: 2436, y: 150, vx: 4, vy: 0, floor: 232, bomb: true, life: 40 })
  tick(3)
  assert.ok(g.fires.length > 0, 'Molotov hits Cleric upper torso cleanly')
}

// 6. World bugs: Manual ladder climb, 0-echo bloodstain skipped, world alive on death, death knockback, Lantern Warp, Boss Rush reset, Tombstones block bullets
{
  const { g, h, tick, until, events, saves } = init()
  // Ladder requires holding S (no auto-climbing when y=0)
  h.x = 1082; tick(1, 'use'); assert.equal(h.act, 'climb')
  const yStart = h.y
  tick(10, null, 0, 0); assert.equal(h.y, yStart, 'ladder does not auto-climb with no key held')
  for (let i = 0; i < 120 && h.y < 384; i++) tick(1, null, 0, 1)
  assert.equal(h.y, 384, 'holding Down descends ladder cleanly')
  // Ladder does NOT grant infinite invulnerability
  h.x = 1836; tick(1, 'use'); tick(10, null, 0, -1); assert.equal(h.ifr, 0, 'no infinite i-frames on ladder')

  // 0-echo death does NOT drop a 0-echo bloodstain, and world keeps ticking while dead!
  h.act = 'idle'; h.y = 232; h.x = 300; g.p.echoes = 0; h.ifr = 0; h.stepIfr = 0
  const mob = g.enemies[0]; mob.x = 390; mob.hp = mob.max; mob.awake = false
  const mobStartX = mob.x
  g.hurt(200, 1); assert.equal(h.act, 'dead'); assert.equal(g.p.stain, null, '0-echo death creates no bloodstain')
  tick(20); assert.notEqual(mob.x, mobStartX, 'enemies keep moving while YOU DIED plays')

  // Death knockback visibly displaces killed enemies
  const { g: g2, h: h2, tick: t2 } = init()
  const e = g2.enemies[0]; const x0 = e.x; h2.x = x0 - 30
  g2.hit(e, 999, 6, 40, 'melee'); assert.equal(e.act, 'dead')
  t2(10); assert.ok(e.x > x0 + 5, 'killing blow knocks enemy backward')

  // Lantern fast travel after Cleric is defeated
  g2.p.cleric = true; g2.p.lamp = 1; assert.ok(g2.warp(0)); assert.equal(g2.p.lamp, 0); assert.equal(g2.h.x, 94)
  assert.ok(g2.warp(1)); assert.equal(g2.p.lamp, 1); assert.equal(g2.h.x, 2688)

  // Tombstones block player pistol bullets too
  const gr = g2.graves[0]; gr.hp = 2
  g2.h.x = gr.x - 40; g2.h.d = 1
  g2.darts.push({ x: gr.x - 20, y: 215, vx: 13.5, vy: 0, life: 10, playerBullet: true, dmg: 15 })
  t2(3); assert.equal(gr.hp, 1, 'intact tombstone blocks player pistol bullet')

  // Boss Rush resets BOTH bosses on death and drops no bloodstain
  const rush = new Hunt(blank(0, true))
  rush.p.cleric = true; rush.p.lamp = 1; rush.p.echoes = 999
  rush.h.ifr = 0; rush.hurt(500, -1)
  assert.equal(rush.p.cleric, false, 'Boss Rush resets Cleric on death')
  assert.equal(rush.p.lamp, 0, 'Boss Rush resets lamp on death')
  assert.equal(rush.p.stain, null, 'Boss Rush drops no bloodstain')
}

// 7. BossMotion keyframe animations & Audio bus independence
{
  const bm = new BossMotion()
  const g = new Hunt(blank())
  const cleric = g.enemies.find(e => e.type === 'cleric')
  cleric.awake = true; cleric.act = 'dead'; cleric.age = 40
  const s = bm.update(cleric, 100, false)
  assert.ok(s.pose.chestV < 60, 'Cleric has real keyframed death collapse pose')

  // Decoupled Audio buses (muting Sound keeps Music gain active!)
  const fakeGain = () => ({ gain: { value: 0, setTargetAtTime(v) { this.value = v }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} })
  const fakeCtx = {
    currentTime: 0, sampleRate: 8000, destination: {},
    createDynamicsCompressor: () => ({ connect() {} }),
    createGain: fakeGain,
    createDelay: () => ({ delayTime: { value: 0 }, connect() {} }),
    createBiquadFilter: () => ({ type: '', frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, Q: { value: 0 }, connect() {} }),
    createBuffer: () => ({ getChannelData: () => new Float32Array(8000) }),
    createBufferSource: () => ({ buffer: null, loop: false, connect() {}, start() {}, stop() {} }),
    createOscillator: () => ({ type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} })
  }
  const opts = { sound: false, music: true, sfxVol: 1, musicVol: 0.75 }
  const cat = new Cathedral(opts)
  cat.unlock(fakeCtx)
  assert.equal(cat.bus.gain.value, 0, 'SFX bus is muted when Sound is Off')
  assert.ok(cat.music.gain.value > 0.25, 'Music bus stays audible when Sound is Off!')
}

// 8. Stage.dispose lifecycle regression
{
  const events = createEvents()
  const s1 = new Stage({ events }, {}, false, new Uint8Array(1))
  const s2 = new Stage({ events }, {}, false, new Uint8Array(1))
  assert.doesNotThrow(() => s1.dispose())
  assert.doesNotThrow(() => s2.dispose())
  let fired = 0
  events.on('impact', () => fired++)
  events.emit('impact', { x: 100, y: 200, dir: 1 })
  assert.equal(fired, 1)
  assert.equal(s1.cleanup, null)
}

// 9. 3-Boss Rush automated completion with pilot + Rank calculation
{
  const rush = new Hunt(blank(0, true))
  for (let i = 0; i < 14000 && !rush.p.malakor; i++) rush.tick(pilot(rush))
  assert.ok(rush.p.cleric && rush.p.valen && rush.p.malakor, '3-Boss Rush completable end-to-end (Cleric + Valen + Malakor)')
  assert.ok(['S+','S','A','B'].includes(bossRank(rush.rushStats)), 'Boss Rush rank calculated cleanly')
}

// 10. Distinct Weapons & Transformation Tradeoffs: Bleed, Thrust Pierce, 2H Guard/Deflect, Player Hyper-Armor, Heavy Shockwave, Split Morphs
{
  // Mobility & dodge weight tradeoffs across forms
  const sC = weaponStance(0, false), sCE = weaponStance(0, true)
  const sS = weaponStance(1, false), sR = weaponStance(1, true)
  assert.ok(sS.move > sR.move && sS.stepCost < sR.stepCost && sS.stepIfr > sR.stepIfr, 'Silver 1H is noticeably lighter/faster than Reliquary 2H')
  assert.ok(sC.move > sCE.move && sC.stepCost < sCE.stepCost, 'Folded Cleaver is more agile than Extended Cleaver')
  assert.equal(sR.twoHand, true); assert.equal(sS.twoHand, false); assert.equal(sCE.twoHand, false)

  // Folded Saw Cleaver builds Bleed & triggers Hemorrhage burst; Extended builds 0 bleed
  const { g, h, tick, until, events } = init()
  const e = g.enemies[0]; e.x = e.home = h.x + 34; e.hp = e.max = 200; e.speed = 0; e.delay = 500; e.bleedMax = 80
  for (let hitNum = 0; hitNum < 3; hitNum++) {
    tick(1, 'light'); until(() => h.act === 'idle')
    e.x = e.home = h.x + 34
  }
  assert.ok(events.includes('hemorrhage'), 'Folded Saw Cleaver triggers arterial Hemorrhage burst')
  assert.ok(e.hp < 100, 'Hemorrhage deals substantial bonus burst damage')
  // Extended Cleaver builds 0 bleed (trades bleed for crowd/vertical reach)
  e.hp = e.max = 200; e.bleed = 0; h.ext = true; g.p.ext = true
  tick(1, 'light'); until(() => h.act === 'idle')
  assert.equal(e.bleed, 0, 'Extended Cleaver does not build Bleed')

  // Split Morph Attacks: Open morph lunges forward; Close morph retreats backward with evade frames!
  h.wpn = 0; h.ext = false; h.sp = 96; h.x = 400; h.d = 1
  e.x = e.home = 434; e.hp = e.max = 500
  tick(1, 'light'); until(() => h.age === h.attack.wind + 1)
  tick(1, 'morph'); assert.equal(h.attack.morphDir, 'open'); assert.equal(h.ext, true)
  const openStart = h.x; until(() => h.act === 'idle')
  assert.ok(h.x > openStart + 10, 'Open morph lunges forward aggressively')
  // Close morph retreats backward & readies pistol
  e.x = e.home = h.x + 48
  tick(1, 'light'); until(() => h.age === h.attack.wind + 1)
  tick(1, 'morph'); assert.equal(h.attack.morphDir, 'close'); assert.equal(h.ext, false)
  assert.ok(h.stepIfr >= 6, 'Close morph grants brief retreating evade frames')
  const closeStart = h.x; until(() => h.act === 'idle')
  assert.ok(h.x < closeStart - 8, 'Close morph steps backward to create spacing')

  // Greatblade Silver: Fencing thrust style & +20% Armor-Piercing vs armored elites
  const { g: gS, h: hS, tick: tS, until: uS } = init()
  hS.wpn = 1; hS.ext = false
  const troll = gS.enemies.find(m => m.type === 'troll')
  hS.y = 384; hS.x = troll.x - 42; hS.d = 1; troll.hp = troll.max = 300; troll.speed = 0; troll.delay = 500
  tS(1, 'heavy'); assert.equal(hS.attack.style, 'thrust'); assert.equal(hS.attack.pierce, true)
  uS(() => troll.hp < 300)
  assert.equal(300 - troll.hp, 72, 'Greatblade Silver heavy thrust deals 60 * 1.20 = 72 piercing damage vs Troll')

  // Greatblade Reliquary 2H: Pistol locked out -> Guard / Perfect Deflect + Standard Block + Player Hyper-Armor + Heavy Shockwave!
  const { g: gR, h: hR, tick: tR, until: uR, events: evR } = init()
  hR.wpn = 1; hR.ext = true; hR.d = 1; hR.x = 400
  const bullets0 = gR.bullets
  // Pressing gun enters 2H Guard instead of firing pistol
  tR(1, 'gun'); assert.equal(hR.act, 'guard'); assert.equal(gR.bullets, bullets0, '2H Reliquary locks out pistol')
  // Perfect Deflect (age <= 9) negates 100% damage, kneels parryable attacker & grants Counter bonus!
  const att = gR.enemies[0]; att.x = 434; att.hp = att.max = 200; att.awake = true
  gR.act(att, 'swing', 50, { kind: 'sweep', wind: 30, reach: 44, parryable: true, armor: false, dmg: 25, hit: false })
  const resDeflect = gR.hurt(25, -1, false, 32, att)
  assert.equal(resDeflect, 'deflect')
  assert.equal(hR.hp, 100, 'Perfect Deflect takes 0 damage')
  assert.equal(att.act, 'kneel', 'Perfect Deflect staggers parryable attacker to their knees')
  assert.ok(hR.counterTime > 0 && evR.includes('deflect'))
  // Standard Guard (age > 9) mitigates 70% damage (30% chip becomes orange Rally)
  uR(() => hR.act === 'idle'); hR.ifr = 0; hR.sp = 96; hR.hp = 100; hR.rally = 0
  tR(1, 'gun'); tR(11)
  const resBlock = gR.hurt(30, -1, false, 32, null)
  assert.equal(resBlock, 'block')
  assert.equal(hR.hp, 91, 'Standard 2H Guard mitigates 70% damage (30 -> 9 chip)')
  assert.equal(hR.rally, 9, 'Guarded chip damage is recoverable via Rally')
  // Player Hyper-Armor during Reliquary 2H Heavy: trades through hits without interrupting swing + spawns player shockwave!
  uR(() => hR.act === 'idle'); hR.ifr = 0; hR.hp = 100; hR.sp = 96
  gR.enemies = [att]; att.x = att.home = hR.x + 95; att.hp = att.max = 300; att.act = 'idle'; att.speed = 0; att.delay = 500
  tR(1, 'heavy'); tR(12)
  assert.equal(gR.hasPlayerArmor(), true, 'Reliquary 2H Heavy has active Player Hyper-Armor')
  gR.hurt(20, -1)
  assert.equal(hR.act, 'swing', 'Player Hyper-Armor prevents swing interruption!')
  assert.equal(hR.hp, 86, 'Hyper-Armor reduces trade damage by 30% (20 -> 14)')
  assert.ok(evR.includes('armorTrade'))
  // Let heavy impact finish -> player shockwave launches and damages enemy 95px away!
  uR(() => gR.waves.some(w => w.playerWave), 40)
  uR(() => att.hp < 300, 40)
  assert.ok(att.hp <= 260, 'Reliquary 2H Heavy shockwave hits distant enemy cleanly')
}

// 11. Expansion: Charged Heavy, Dash-Attack, Plunge Attack, Fire Paper, Runes, Oil Urns, Loot, NPC + Music Box, Boss 3 Malakor & Dialogue!
{
  // Charged Heavy (Hold R2 >= 24 ticks -> glint -> posture-breaks normal enemy into Visceral kneel!)
  const { g, h, tick, until, events } = init()
  const e = g.enemies[0]; e.x = e.home = h.x + 36; e.hp = e.max = 300; e.speed = 0; e.delay = 500
  g.tick({ x: 0, y: 0, action: 'heavy', holdHeavy: true })
  assert.equal(h.act, 'heavyCharge')
  for (let i = 0; i < 26; i++) g.tick({ x: 0, y: 0, action: null, holdHeavy: true })
  assert.ok(events.includes('chargeReady'), 'Charged heavy flashes at full charge')
  g.tick({ x: 0, y: 0, action: null, holdHeavy: false })
  assert.equal(h.act, 'swing'); assert.equal(h.attack.charged, true)
  until(() => e.act === 'kneel', 40)
  assert.equal(e.act, 'kneel', 'Charged heavy breaks posture into Visceral kneel')

  // Quickstep Dash-Attack
  until(() => h.act === 'idle')
  tick(1, 'step', 1); tick(10); tick(1, 'light')
  assert.equal(h.act, 'swing'); assert.equal(h.attack.dashAttack, true, 'Light mid-quickstep triggers Quickstep Dash-Attack')

  // Multi-tier platform + Crushing Plunging Attack!
  until(() => h.act === 'idle')
  h.x = 560; h.y = 232; h.offset = 68; h.vy = 0 // Butcher high balcony
  assert.equal(g.isGrounded(), true, 'Stands cleanly on high balcony platform')
  e.x = e.home = 568; e.hp = e.max = 300; e.act = 'idle'; e.offset = 0
  h.x = 560; h.offset = 54; h.vy = -1
  tick(1, 'light'); assert.equal(h.act, 'plunge', 'Attacking while falling from height triggers Plunging Attack')
  until(() => h.offset === 0, 30)
  assert.ok(e.hp < 250, 'Plunging attack crushes enemy below')

  // Fire Paper ignites blade (+50% vs beasts)
  until(() => h.act === 'idle')
  const p0 = g.papers
  tick(26, 'paper'); assert.equal(g.papers, p0 - 1); assert.ok(h.fireBuff > 800)

  // Oil Urn detonation damages nearby enemies & spawns fire
  const urn = g.urns[0]; e.x = e.home = urn.x + 25; e.hp = e.max = 200
  g.detonateUrn(urn)
  assert.equal(urn.hp, 0); assert.ok(e.hp < 160, 'Oil urn explosion burns nearby enemies')

  // World Loot & Caryll Runes (Clawmark, Blood Rapture, Oedon Writhe)
  const clawLoot = g.pickups.find(l => l.rune === 'clawmark')
  h.x = clawLoot.x; h.y = clawLoot.y; h.offset = clawLoot.offset
  tick(1, 'use')
  assert.ok(g.p.runes.includes('clawmark') && g.hasRune('clawmark'), 'Picking up Clawmark Rune unlocks & equips it')
  g.p.runes.push('rapture', 'writhe'); g.toggleRune('rapture')
  assert.equal(g.p.equipped.length, 2)
  // Blood Rapture heals +30 HP on visceral!
  h.y = 232; h.offset = 0; h.hp = 50; h.rally = 0; h.d = 1
  e.y = 232; e.x = h.x + 30; e.hp = e.max = 400; g.act(e, 'kneel', 100)
  assert.equal(g.executionReady(), e)
  tick(1, 'light')
  assert.equal(h.act, 'execute')
  until(() => h.hp > 50, 30)
  assert.equal(h.hp, 80, 'Blood Rapture Rune heals +30 HP on Visceral Execution')

  // Red-Lantern Window NPC + Tiny Music Box staggers Father Valen with dialogue!
  const { g: gN, h: hN, tick: tN } = init()
  hN.x = 278; hN.y = 232
  tN(1, 'use'); assert.ok(gN.dialogue?.speaker.includes('Window'))
  tN(1, 'use'); assert.equal(gN.p.musicBox, true, 'Window NPC gifts Tiny Music Box on 2nd interaction')
  const valen = gN.enemies.find(m => m.type === 'valen')
  hN.x = valen.x - 120; valen.awake = true; gN.act(valen, 'idle', 0)
  tN(1, 'musicBox')
  assert.equal(valen.act, 'kneel', 'Tiny Music Box staggers Father Valen')
  assert.match(gN.dialogue.text, /cursed tune/i, 'Valen reacts with spoken dialogue to Music Box')

  // Boss 3: Archbishop Malakor awakening dialogue, intro camera pan, Phase 2 Pillars, BossMotion & Lantern III warp!
  valen.hp = 0; valen.awake = false
  const mal = gN.enemies.find(m => m.type === 'malakor')
  assert.ok(mal, 'Archbishop Malakor exists in Zone 5 Sanguine Nave')
  hN.x = 3760; tN(2)
  assert.equal(mal.awake, true); assert.ok(gN.introTicks > 0, 'Boss awakening triggers intro camera pan')
  assert.match(gN.dialogue.speaker, /Malakor/, 'Malakor speaks on awakening')
  const bm = new BossMotion()
  const ms = bm.update(mal, 200, false)
  assert.ok(ms.pose && ms.pose.hover > 0, 'Malakor animates with BossMotion keyframes')
  // Phase 2 triggers lightning & speech
  gN.hit(mal, 600, 5, 0, 'melee')
  assert.equal(mal.phase, 2); assert.ok(gN.lightning > 0); assert.match(gN.dialogue.text, /RED CHOIR/i)
  // Lantern III warp works once Valen is beaten
  gN.p.cleric = true; gN.p.valen = true
  assert.ok(gN.warp(2)); assert.equal(gN.h.x, 3530)

  // Death quick-retry skips long respawn wait after banner settles
  gN.h.ifr = 0; gN.h.stepIfr = 0; gN.hurt(500, -1)
  assert.equal(gN.h.act, 'dead')
  for (let i = 0; i < 58; i++) gN.tick({ x: 0, y: 0, action: null })
  const deadHero = gN.h
  gN.tick({ x: 0, y: 0, action: null, retry: true })
  assert.notEqual(gN.h, deadHero, 'Quick-retry respawns immediately once death settles')
}

// 12. Combat Precision Pass: Reliable Pistol Parries, Enemy Swept Volumes, Stamina Exploit Fixes & Resist/Stagger Events
{
  // 12a. Pistol parries: long flight time on visible gold star, close-range dog, point-blank no-trade, moving enemy, no stale target, no cover bypass
  {
    const { g, h, tick, until } = init()
    const t = g.enemies[0]
    // Medium/far range (~140px, ~8 ticks bullet travel) fired on last visible gold star tick still parries in same attack
    h.x = 300; h.d = 1; h.hp = 100
    t.x = t.home = 440; t.hp = t.max = 200; t.awake = true; t.speed = 0; t.delay = 200
    g.act(t, 'swing', 58, { kind: 'sweep', wind: 32, reach: 42, parryable: true, armor: false, dmg: 16, hit: false })
    t.age = 31 // last visible gold-star frame
    assert.equal(g.parry(t), true)
    tick(1, 'gun')
    until(() => t.act === 'kneel', 14)
    assert.equal(t.act, 'kneel', 'Gold-star shot at 140px parries when projectile reaches target in same attack')

    // Point-blank parry on last gold-star frame interrupts BEFORE enemy deals damage
    until(() => h.act === 'idle')
    h.hp = 100; h.ifr = 0; h.x = 300; h.d = 1
    t.x = t.home = 318; t.hp = t.max = 200; t.d = -1
    g.act(t, 'swing', 58, { kind: 'sweep', wind: 32, reach: 42, parryable: true, armor: false, dmg: 16, hit: false })
    t.age = 31
    tick(1, 'gun')
    assert.equal(t.act, 'kneel', 'Point-blank gold-star shot parries immediately on impact tick')
    assert.equal(h.hp, 100, 'Point-blank parry prevents enemy from damaging hunter on same tick')

    // Close-range biting dog (standing hunter aims down instead of shooting over dog head)
    until(() => h.act === 'idle')
    const dog = g.enemies.find(e => e.type === 'dog')
    dog.y = 232; dog.x = dog.home = h.x + 26; dog.d = -1; dog.hp = dog.max = 80; dog.awake = true
    g.enemies = [dog]
    g.act(dog, 'swing', 50, { kind: 'bite', wind: 24, reach: 40, parryable: true, armor: false, low: true, dmg: 13, hit: false })
    dog.age = 22
    assert.equal(g.parry(dog), true)
    tick(1, 'gun')
    until(() => dog.act === 'kneel', 6)
    assert.equal(dog.act, 'kneel', 'Standing pistol shot reliably aims down and parries close-range dog')

    // Moving/diving enemy (Malakor dive mid-arc on visible gold star)
    const { g: gM, h: hM, tick: tM, until: uM } = init()
    const mal = gM.enemies.find(e => e.type === 'malakor')
    gM.enemies = [mal]
    hM.x = 3950; hM.y = 232; hM.d = 1
    mal.x = 4070; mal.y = 232; mal.d = -1; mal.awake = true; mal.phase = 2; mal.hp = mal.max = 900
    gM.act(mal, 'swing', 62, { kind: 'dive', wind: 32, reach: 86, parryable: true, armor: true, low: false, dmg: 30, leap: -110, hit: false })
    mal.age = 24; mal.offset = 47; mal.vx = -110 / 13
    assert.equal(gM.parry(mal), true)
    tM(1, 'gun')
    uM(() => mal.act === 'kneel', 12)
    assert.equal(mal.act, 'kneel', 'Pistol shot tracks and parries moving/diving enemy on visible gold star')
  }

  // 12b. No stale target, no cross-attack parry, and no cover bypass
  {
    const { g, h, tick } = init()
    const eFront = g.enemies[0], eBack = g.enemies[1]
    g.enemies = [eFront, eBack]
    h.x = 300; h.d = 1
    // Closer non-parrying enemy blocks shot meant for farther parrying enemy (no stale target)
    eFront.x = eFront.home = 345; eFront.hp = eFront.max = 200; eFront.awake = true; eFront.speed = 0; eFront.delay = 200
    eBack.x = eBack.home = 410; eBack.hp = eBack.max = 200; eBack.awake = true; eBack.speed = 0; eBack.delay = 200
    g.act(eFront, 'idle', 0)
    g.act(eBack, 'swing', 58, { kind: 'sweep', wind: 32, reach: 42, parryable: true, armor: false, dmg: 16, hit: false })
    eBack.age = 28
    tick(1, 'gun'); tick(8)
    assert.notEqual(eFront.act, 'kneel', 'Front non-parrying enemy must NOT inherit stale parry from back enemy')
    assert.ok(eFront.hp < 200, 'Bullet hits front enemy for normal damage')
    assert.notEqual(eBack.act, 'kneel', 'Blocked bullet must not bypass front enemy to parry back enemy')

    // Stale attack check: if target finishes swing (or starts new attack) before bullet arrives, no parry
    const { g: g2, h: h2, tick: t2 } = init()
    const target = g2.enemies[0]
    g2.enemies = [target]; g2.graves = []; g2.urns = []
    h2.x = 300; h2.d = 1
    target.x = target.home = 460; target.hp = target.max = 200; target.awake = true; target.speed = 0; target.delay = 200
    g2.act(target, 'swing', 35, { kind: 'sweep', wind: 32, reach: 42, parryable: true, armor: false, dmg: 16, hit: false })
    target.age = 31
    t2(1, 'gun')
    // Target finishes swing & enters new idle/non-parry state before bullet arrives (~9 ticks)
    t2(12)
    assert.notEqual(target.act, 'kneel', 'Bullet arriving after attack ended must not trigger stale parry')
    assert.ok(target.hp < 200, 'Late bullet still deals normal pistol damage')

    // Cover check: tall intact tombstone between hunter and parrying enemy blocks bullet (no cover bypass)
    const { g: g3, h: h3, tick: t3 } = init()
    const valen = g3.enemies.find(e => e.type === 'valen')
    const gr = g3.graves[2] // x = 3109, h = 39 (chest-high cover)
    g3.enemies = [valen]
    h3.x = gr.x - 40; h3.d = 1
    valen.x = gr.x + 35; valen.d = -1; valen.awake = true; valen.hp = valen.max = 900; valen.speed = 0; valen.delay = 200
    gr.hp = 2
    g3.act(valen, 'swing', 64, { kind: 'combo', wind: 28, reach: 58, parryable: true, armor: false, dmg: 20, hit: false })
    valen.age = 24
    assert.equal(g3.parry(valen), true)
    t3(1, 'gun'); t3(2)
    assert.equal(gr.hp, 1, 'Tombstone absorbs player bullet between hunter and parrying boss')
    assert.notEqual(valen.act, 'kneel', 'Cover blocks bullet so parrying boss behind tombstone is NOT parried')

    // Closest-hit ordering: enemy IN FRONT of tombstone gets parried, tombstone behind is untouched
    g3.act(h3, 'idle', 0); h3.x = gr.x - 45; h3.d = 1
    valen.x = gr.x - 16; gr.hp = 2
    g3.act(valen, 'swing', 64, { kind: 'combo', wind: 28, reach: 58, parryable: true, armor: false, dmg: 20, hit: false })
    valen.age = 24
    t3(1, 'gun'); t3(3)
    assert.equal(valen.act, 'kneel', 'Enemy in front of tombstone is parried cleanly')
    assert.equal(gr.hp, 2, 'Tombstone behind enemy does not steal the bullet')
  }

  // 12c. Animation-matched enemy melee swept volumes: facing, verticality, jump, crouch, and multi-strikes
  {
    // Facing: forward sweep hits in front, misses behind
    const { g, h, tick } = init()
    const saw = g.enemies.find(e => e.type === 'saw')
    g.enemies = [saw]
    saw.x = saw.home = 500; saw.d = 1; saw.awake = true; saw.delay = 200; saw.speed = 0
    h.x = 480; h.hp = 100; h.ifr = 0 // behind saw
    g.act(saw, 'swing', 72, { kind: 'cleave', wind: 42, reach: 50, parryable: true, armor: true, low: false, dmg: 25, hit: false })
    saw.age = 39
    tick(10)
    assert.equal(h.hp, 100, 'Standing behind facing enemy avoids forward weapon sweep')

    // Same swing hits when standing in front of facing enemy
    h.x = 535; h.hp = 100; h.ifr = 0; saw.x = 500; saw.d = 1
    g.act(saw, 'swing', 72, { kind: 'cleave', wind: 42, reach: 50, parryable: true, armor: true, low: false, dmg: 25, hit: false })
    saw.age = 39
    tick(10)
    assert.equal(h.hp, 75, 'Standing in front of weapon sweep takes melee damage')

    // Verticality: perched rifleman bayonet misses hunter on street below, hits hunter on perch
    const { g: gR, h: hR, tick: tR } = init()
    const rifle = gR.enemies.find(e => e.type === 'rifle')
    gR.enemies = [rifle]
    rifle.x = rifle.home = 786; rifle.offset = 32; rifle.d = -1; rifle.awake = true
    hR.x = 762; hR.y = 232; hR.offset = 0; hR.hp = 100; hR.ifr = 0
    gR.act(rifle, 'swing', 46, { kind: 'bayonet', wind: 22, reach: 42, parryable: true, armor: false, low: false, dmg: 14, hit: false })
    rifle.age = 19
    tR(8)
    assert.equal(hR.hp, 100, 'Perched rifleman bayonet misses hunter standing on street below')
    hR.x = 766; hR.offset = 32; hR.vy = 0; hR.hp = 100; hR.ifr = 0
    gR.act(rifle, 'swing', 46, { kind: 'bayonet', wind: 22, reach: 42, parryable: true, armor: false, low: false, dmg: 14, hit: false })
    rifle.age = 19
    tR(8)
    assert.equal(hR.hp, 86, 'Perched rifleman bayonet hits hunter standing on same perch')

    // Jump clears Troll low ground slam; standing gets crushed
    const { g: gT, h: hT, tick: tT } = init()
    const troll = gT.enemies.find(e => e.type === 'troll')
    gT.enemies = [troll]
    troll.y = 384; troll.x = troll.home = 1500; troll.d = -1; troll.awake = true; troll.speed = 0; troll.delay = 200
    hT.y = 384; hT.x = 1455; hT.offset = 0; hT.hp = 100; hT.ifr = 0
    gT.act(troll, 'swing', 86, { kind: 'slam', wind: 52, reach: 72, parryable: false, armor: true, low: true, dmg: 34, hit: false })
    troll.age = 42
    tT(1, 'jump')
    tT(16)
    assert.equal(hT.hp, 100, 'Jumping cleanly clears Troll low ground slam swept volume')

    // Crouch ducks under Malakor horizontal lance; standing gets impaled
    const { g: gL, h: hL, tick: tL } = init()
    const mal = gL.enemies.find(e => e.type === 'malakor')
    gL.enemies = [mal]
    mal.x = 4100; mal.d = -1; mal.awake = true; mal.speed = 0; mal.delay = 200
    hL.x = 4035; hL.hp = 100; hL.ifr = 0
    gL.act(mal, 'swing', 66, { kind: 'lance', wind: 36, reach: 92, parryable: false, armor: true, low: false, dmg: 31, hit: false })
    mal.age = 32
    for (let i = 0; i < 12; i++) tL(1, null, 0, 1) // crouch
    assert.equal(hL.hp, 100, 'Crouching ducks cleanly beneath Malakor horizontal staff lance')
    mal.x = 4100; hL.x = 4035; hL.hp = 100; hL.ifr = 0
    gL.act(mal, 'swing', 66, { kind: 'lance', wind: 36, reach: 92, parryable: false, armor: true, low: false, dmg: 31, hit: false })
    mal.age = 32
    for (let i = 0; i < 12; i++) tL(1, null, 0, 0) // stand
    assert.equal(hL.hp, 69, 'Standing hunter is impaled by Malakor horizontal staff lance')

    // Multi-strike: Saw combo 2nd strike hits independently if 1st strike missed/dodged
    const { g: gC, h: hC, tick: tC } = init()
    const saw2 = gC.enemies.find(e => e.type === 'saw')
    gC.enemies = [saw2]
    saw2.x = saw2.home = 500; saw2.d = 1; saw2.awake = true; saw2.speed = 0; saw2.delay = 200
    hC.x = 590; hC.hp = 100; hC.ifr = 0 // out of range for strike 1
    gC.act(saw2, 'swing', 68, { kind: 'combo', wind: 30, reach: 46, parryable: true, armor: false, low: false, dmg: 17, hit: false, hit2: false })
    saw2.age = 27
    tC(8) // strike 1 finishes at age 33
    assert.equal(hC.hp, 100, 'Out-of-range hunter avoids strike 1 of Saw combo')
    hC.x = saw2.x + 34 // step into strike 2 sweep
    tC(14) // strike 2 sweeps around age 42..46
    assert.equal(hC.hp, 83, 'Second strike of Saw combo independently hits hunter')

    // Multi-strike: Valen P2 Flurry delivers multiple independent claw hits if not dodged
    const { g: gF, h: hF, tick: tF } = init()
    const valF = gF.enemies.find(e => e.type === 'valen')
    gF.enemies = [valF]; gF.graves = []
    valF.phase = 2; valF.x = 3100; valF.d = 1; valF.awake = true; valF.speed = 0; valF.delay = 200
    hF.x = 3145; hF.hp = 200; hF.ifr = 0
    gF.act(valF, 'swing', 62, { kind: 'flurry', wind: 24, reach: 66, parryable: true, armor: true, low: false, dmg: 14, hit: false, hit2: false, hit3: false })
    valF.age = 21
    let hitsLanded = 0, lastHp = hF.hp
    for (let i = 0; i < 40; i++) {
      tF(1)
      if (hF.hp < lastHp) { hitsLanded++; lastHp = hF.hp }
      hF.x = valF.x + 42 // stay in claw reach
    }
    assert.ok(hitsLanded >= 2, `Valen P2 flurry multi-strike connects independently (${hitsLanded} hits)`)
  }

  // 12d. Stamina tiny-positive exploit blocked across actions, while responsive buffering is preserved
  {
    const { g, h, tick } = init()
    g.enemies = []
    // Tiny-positive stamina cannot trigger heavy, light, step, backstep, heavyCharge, plunge, or 2H guard
    h.sp = 1; h.wait = 40
    tick(1, 'heavy'); assert.equal(h.act, 'idle', '1 SP cannot launch heavy attack')
    g.tick({ x: 0, y: 0, action: 'heavy', holdHeavy: true }); assert.equal(h.act, 'idle', '1 SP cannot enter charged heavy')
    tick(1, 'light'); assert.equal(h.act, 'idle', '1 SP cannot launch light attack')
    tick(1, 'step', 1); assert.equal(h.act, 'idle', '1 SP cannot launch quickstep')
    tick(1, 'step', 0); assert.equal(h.act, 'idle', '1 SP cannot launch backstep')
    // Reliquary 2H heavy (cost 38) cannot launch with 20 SP
    h.wpn = 1; h.ext = true; h.sp = 20; h.wait = 40
    tick(1, 'heavy'); assert.equal(h.act, 'idle', '20 SP cannot exploit 38-SP Reliquary 2H heavy')
    tick(1, 'gun'); assert.equal(h.act, 'guard', '20 SP CAN pay 10-SP 2H Reliquary guard')
    assert.equal(h.sp, 10)
    // Stamina-free actions still work at 0 SP (jump, 1H pistol, calm morph)
    h.act = 'idle'; h.wpn = 0; h.ext = false; h.sp = 0; h.wait = 40
    tick(1, 'morph'); assert.equal(h.act, 'shift', 'Calm morph works at 0 SP')
    h.act = 'idle'; h.ext = false; h.sp = 0; h.wait = 40
    tick(1, 'jump'); assert.ok(h.offset > 0, 'Jump works at 0 SP')

    // Responsive buffering: pressing step 2 SP short while regenerating fires automatically once SP crosses cost
    h.act = 'idle'; h.offset = 0; h.vy = 0; h.wpn = 0; h.ext = false
    const stepCost = weaponStance(0, false).stepCost
    h.sp = stepCost - 2; h.wait = 0
    tick(1, 'step', 1)
    assert.equal(h.act, 'idle', 'Still waiting on 1st tick while SP < cost')
    for (let i = 0; i < 4 && h.act !== 'step'; i++) tick(1, null, 1)
    assert.equal(h.act, 'step', 'Buffered quickstep fires automatically as soon as stamina regenerates to cost')
  }

  // 12e. Emit 'resist' on armor-prevented stagger & 'stagger' on regular poise break, without per-frame spam
  {
    const evs = []
    const g = new Hunt(blank(), e => evs.push(e))
    const troll = g.enemies.find(e => e.type === 'troll')
    const saw = g.enemies.find(e => e.type === 'saw')
    troll.awake = true; troll.hp = troll.max = 500; troll.poise = 0
    g.h.y = 384; g.h.x = troll.x - 40; g.h.d = 1
    // Armored slam: small poise hit (wouldn't stagger anyway) does NOT emit 'resist'
    g.act(troll, 'swing', 86, { kind: 'slam', wind: 52, reach: 72, parryable: false, armor: true, low: true, dmg: 34, hit: false })
    troll.age = 20
    g.hit(troll, 10, 3, 20, 'melee')
    assert.equal(evs.filter(e => e.type === 'resist').length, 0, 'Sub-threshold armored hit does not emit resist')
    // Poise-breaking hit during hyper-armor emits 'resist' at enemy and does NOT stagger
    g.hit(troll, 20, 7, 150, 'melee')
    assert.equal(troll.act, 'swing')
    const resists1 = evs.filter(e => e.type === 'resist')
    assert.equal(resists1.length, 1, 'Armor preventing stagger emits resist event')
    assert.equal(resists1[0].x, troll.x, 'Resist event emitted at enemy x')
    // Consecutive hits within cooldown ticks do NOT spam 'resist' per-frame
    g.time++; g.hit(troll, 10, 5, 80, 'melee')
    g.time++; g.hit(troll, 10, 5, 80, 'melee')
    assert.equal(evs.filter(e => e.type === 'resist').length, 1, 'No per-frame resist spam on rapid consecutive hits')
    // After cooldown window passes, another stagger-preventing armored hit can emit 'resist' again
    g.time += 15; g.hit(troll, 10, 5, 80, 'melee')
    assert.equal(evs.filter(e => e.type === 'resist').length, 2, 'Resist emits again after cooldown on later armored resistance')

    // Regular poise break on unarmored enemy emits 'stagger' once at enemy
    saw.awake = true; saw.hp = saw.max = 200; saw.poise = 0; g.act(saw, 'idle', 0)
    g.h.y = 232; g.h.x = saw.x - 30; g.h.d = 1
    g.hit(saw, 15, 5, saw.poiseMax, 'melee')
    assert.equal(saw.act, 'hurt', 'Regular poise break staggers unarmored enemy')
    const staggers = evs.filter(e => e.type === 'stagger')
    assert.equal(staggers.length, 1, 'Regular poise break emits stagger event once')
    assert.equal(staggers[0].x, saw.x, 'Stagger event emitted at enemy x')
  }
}

// Reach both bells from neighboring platforms with ordinary movement.
{
 const {g,h,tick,saves}=init()
 g.enemies=[]
 for(const [x,y,offset,d,id] of [[610,232,68,1,'vestry'],[1403,384,48,-1,'ossuary']]){
  Object.assign(h,{x,y,offset,vx:0,vy:0})
  tick(21,'jump',d);tick(25)
  assert.equal(g.interactable()?.shrine?.id,id)
  assert.equal(g.motion.action,'idle')
  tick(1,'use')
  assert.ok(g.p.loot.includes(id))
  tick(1,'use',0,1)
  const keeper=g.enemies.find(e=>e.vow?.id===id)
  assert.ok(keeper)
  assert.equal(g.interactable()?.trial,false)
  g.hit(keeper,5000,4,5,'melee')
  assert.ok(saves.at(-1).loot.includes('trial-'+id))
  tick(10)
 }
 assert.ok(g.interactable().linked)
 tick(1,'use')
 assert.equal(h.y,232);assert.equal(h.offset,102)
 tick(1,'use')
 assert.equal(h.y,384);assert.equal(h.offset,86)
}
for(const [wpn,ext,id] of [[0,false,'cleaver'],[0,true,'cleaverExt'],[1,false,'silver'],[1,true,'reliquary']]){
 const {g,h,tick,events}=init()
 const e=g.enemies[0];g.enemies=[e];e.delay=120
 Object.assign(h,{x:344,wpn,ext})
 tick(1,'light',0,1)
 assert.equal(h.attack.technique,id)
 tick(59)
 assert.ok(e.hp<e.max)
 if(id==='silver')assert.ok(h.x<344)
 if(id==='cleaver')assert.ok(e.bleed>0)
 if(id==='cleaverExt')assert.ok(e.x<380)
 if(id==='reliquary')assert.equal(events.filter(k=>k==='shockwave').length,1)
}

// 13. Enemy Variants (knight, crawler, cantor, gargoyle, ambusher), Branching High Paths, Optional Miniboss & Shortcuts
{
  // 13a. Knight: frontal shield block emits 'shield', heavy breaks shield, behind bypasses + backstab bonus
  {
    const { g, h, tick, until, events } = init()
    const knight = g.enemies.find(e => e.variant === 'knight' && !e.miniboss)
    assert.ok(knight && knight.type === 'fork', 'Knight uses fork rig with variant="knight"')
    g.enemies = [knight]
    knight.x = knight.home = 500; knight.y = 232; knight.d = -1; knight.awake = true; knight.speed = 0; knight.delay = 500; knight.hp = knight.max = 200
    // Frontal light attack blocked -> 0 dmg, emits 'shield'
    h.x = 466; h.y = 232; h.d = 1; h.wpn = 0; h.ext = false
    tick(1, 'light'); until(() => h.act === 'idle')
    assert.equal(knight.hp, 200, 'Knight frontal shield blocks light melee attack')
    assert.ok(events.includes('shield'), 'Knight shield block emits shield event')
    // Frontal pistol shot also blocked
    const shieldsBefore = events.filter(e => e === 'shield').length
    tick(1, 'gun'); until(() => h.act === 'idle')
    assert.equal(knight.hp, 200, 'Knight frontal shield blocks non-parry pistol shot')
    assert.ok(events.filter(e => e === 'shield').length > shieldsBefore, 'Blocked pistol shot emits shield event')
    // Frontal heavy attack breaks shield and deals damage
    h.x = 466; h.d = 1; h.sp = 96
    tick(1, 'heavy'); until(() => h.act === 'idle')
    assert.ok(knight.hp < 200, 'Heavy attack counters Knight frontal shield')
    assert.ok(knight.shieldBreak > 0, 'Heavy counter opens Knight shieldBreak window')
    // Attack from behind bypasses intact shield and deals backstab bonus
    knight.shieldBreak = 0; knight.hp = 200; knight.x = knight.home = 500; knight.d = -1; knight.turnDelay = 0
    g.act(knight, 'idle', 0)
    h.x = 532; h.d = -1 // behind knight (knight faces -1)
    tick(1, 'light'); until(() => h.act === 'idle')
    assert.ok(knight.hp <= 173, `Attacking Knight from behind bypasses shield with backstab bonus (hp=${knight.hp})`)
  }

  // 13b. Crawler (low dog), Cantor (bell support), Gargoyle (hovering dive), Ambusher (wakes near)
  {
    const { g, h, tick, until, events } = init()
    const crawler = g.enemies.find(e => e.variant === 'crawler')
    const cantor = g.enemies.find(e => e.variant === 'cantor')
    const gargoyle = g.enemies.find(e => e.variant === 'gargoyle')
    const ambusher = g.enemies.find(e => e.variant === 'ambusher')
    assert.ok(crawler && crawler.type === 'dog', 'Crawler uses dog rig')
    assert.ok(cantor && cantor.type === 'torch', 'Cantor uses torch rig')
    assert.ok(gargoyle && gargoyle.type === 'dog', 'Gargoyle uses dog rig')
    assert.ok(ambusher && ambusher.type === 'saw', 'Ambusher uses saw rig')

    // Ambusher stays lurking at distance 110, wakes near (< 64) with immediate strike & 'ambush' event
    g.enemies = [ambusher]
    ambusher.x = ambusher.home = 680; ambusher.y = 232
    h.x = 570; h.y = 232; tick(5)
    assert.equal(ambusher.awake, false, 'Ambusher stays dormant at medium range')
    assert.equal(ambusher.lurking, true)
    h.x = 630; tick(2)
    assert.equal(ambusher.awake, true, 'Ambusher wakes when Hunter steps near')
    assert.equal(ambusher.lurking, false)
    assert.equal(ambusher.act, 'swing', 'Ambusher launches immediate surprise swing on wake')
    assert.ok(events.includes('ambush'), 'Ambusher emits ambush event')

    // Cantor rings bell to heal and buff nearby ally
    const { g: gC, h: hC, tick: tC, events: evC } = init()
    const cant = gC.enemies.find(e => e.variant === 'cantor')
    const ally = gC.enemies.find(e => e.type === 'torch' && !e.variant)
    gC.enemies = [cant, ally]
    cant.x = cant.home = 600; cant.y = 232; cant.awake = true; cant.delay = 0; cant.chantCd = 0
    ally.x = ally.home = 560; ally.y = 232; ally.hp = 30; ally.max = 74; ally.awake = false; ally.speed = 0
    hC.x = 490; hC.y = 232; hC.ifr = 999
    tC(45)
    assert.ok(evC.includes('chant') && evC.includes('votive'), 'Cantor casts bell support chant')
    assert.ok(ally.hp > 30 && ally.buffTimer > 0, 'Cantor chant heals and buffs nearby allies')

    // Gargoyle hovers in air, dives toward hunter, and crashes to ground when parried
    const { g: gG, h: hG, tick: tG, until: uG } = init()
    const garg = gG.enemies.find(e => e.variant === 'gargoyle')
    gG.enemies = [garg]
    assert.ok(garg.offset >= 40, 'Gargoyle starts hovering above street')
    garg.x = garg.home = 600; garg.y = 232; garg.awake = true; garg.delay = 0
    hG.x = 490; hG.y = 232; hG.d = 1
    tG(2)
    assert.equal(garg.act, 'swing'); assert.equal(garg.attack.kind, 'dive', 'Hovering Gargoyle initiates dive attack')
    // Parry dive -> crashes gargoyle to ground!
    garg.age = garg.attack.wind - 4
    tG(1, 'gun')
    uG(() => garg.act === 'kneel', 12)
    assert.equal(garg.offset, 0, 'Parrying Gargoyle dive crashes it to ground level')
  }

  // 13c. Branching High Paths, Shortcuts & Optional Miniboss
  {
    const { g, h, tick, events } = init()
    // Alley Rooftop shortcut locked from below, unlocked from high rooftop, then travels both ways
    const alleySc = shortcuts.find(s => s.id === 'shortcut-alley')
    Object.assign(h, { x: alleySc.to.x, y: alleySc.to.y, offset: alleySc.to.offset, vy: 0 })
    assert.equal(g.interactable()?.id, 'shortcut')
    assert.equal(g.interactable()?.open, false)
    tick(1, 'use'); assert.ok(!g.p.loot.includes(alleySc.id), 'Cannot unlock rooftop shortcut from below')
    Object.assign(h, { x: alleySc.from.x, y: alleySc.from.y, offset: alleySc.from.offset, vy: 0 })
    assert.equal(g.interactable()?.id, 'shortcut')
    tick(1, 'use')
    assert.ok(g.p.loot.includes(alleySc.id), 'Unlocking rooftop shortcut persists in loot')
    assert.ok(events.includes('gate'))
    tick(1, 'use')
    assert.equal(h.x, alleySc.to.x); assert.equal(h.offset, alleySc.to.offset, 'Using opened shortcut travels to street')
    tick(1, 'use')
    assert.equal(h.x, alleySc.from.x); assert.equal(h.offset, alleySc.from.offset, 'Using opened shortcut travels back to rooftop')

    // Optional Miniboss on High Belfry stays asleep from street, wakes on Belfry, and rewards Inquisitor armor
    const mb = g.enemies.find(e => e.miniboss)
    assert.ok(mb && mb.variant === 'knight' && mb.offset === 52, 'Optional miniboss Iron Inquisitor guards High Belfry')
    Object.assign(h, { x: mb.x - 40, y: 232, offset: 0, vy: 0 })
    tick(3); assert.equal(mb.awake, false, 'Optional miniboss ignores ground-floor hunter')
    Object.assign(h, { x: mb.x - 40, y: 232, offset: 52, vy: 0 })
    tick(3); assert.equal(mb.awake, true, 'Optional miniboss wakes when hunter climbs High Belfry')
    mb.shieldBreak = 99
    g.hit(mb, 5000, 8, 0, 'execute')
    assert.ok(g.p.armors.includes('inquisitor'), 'Defeating Optional Miniboss grants Inquisitor Plate armor')
    assert.ok(g.p.loot.includes(mb.minibossId), 'Optional Miniboss defeat persists')
    g.start()
    assert.equal(g.enemies.some(e => e.miniboss), false, 'Defeated Optional Miniboss does not respawn')
  }
}

// 14. 3 New Weapons (wpn 2 Chain Flail, 3 Church Hammer, 4 Twin Blades), swap cycling, wpn2/3/4, ARTS, accurate reach
{
  const { g, h, tick, until } = init()
  g.enemies = []
  // Swap cycles 0 -> 1 -> 2 -> 3 -> 4 -> 0
  for (const expected of [1, 2, 3, 4, 0]) {
    tick(1, 'swap'); assert.equal(h.wpn, expected, `swap cycles to weapon ${expected}`)
    until(() => h.act === 'idle')
  }
  // Direct weapon keys wpn2, wpn3, wpn4
  for (const [cmd, idx] of [['wpn2', 2], ['wpn3', 3], ['wpn4', 4], ['wpn4', 4]]) {
    tick(1, cmd); assert.equal(h.wpn, idx, `${cmd} equips weapon ${idx}`)
    until(() => h.act === 'idle')
  }

  // Every weapon x ext stance matches weaponStance interface & has a working ARTS entry
  for (let wpn = 0; wpn < 5; wpn++) {
    for (const ext of [false, true]) {
      const st = weaponStance(wpn, ext)
      assert.ok(st.id && st.name && st.trait && typeof st.twoHand === 'boolean' && st.move > 0 && st.stepCost > 0)
      assert.ok(ARTS[st.id] && ARTS[st.id].name && ARTS[st.id].desc && ARTS[st.id].cost > 0, `ARTS[${st.id}] exists`)
    }
  }
  for (const [wpn, ext, id] of [[2, false, 'flail'], [2, true, 'flailExt'], [3, false, 'hammer'], [3, true, 'hammerExt'], [4, false, 'twins'], [4, true, 'twinsExt']]) {
    const { g: gA, h: hA, tick: tA } = init()
    const e = gA.enemies[0]; gA.enemies = [e]; e.delay = 200; e.speed = 0; e.x = e.home = 382
    Object.assign(hA, { x: 344, wpn, ext, sp: 96 })
    tA(1, 'light', 0, 1)
    assert.equal(hA.attack.technique, id, `Weapon art triggers for ${id}`)
    tA(65)
    assert.ok(e.hp < e.max, `Weapon art ${id} damages enemy`)
  }

  // Accurate reach: Uncoiled Chain Flail (wpn 2, ext=true, len 74) hits distant foe that Split Twin Blades (wpn 4, ext=true, len 29) misses
  const { g: gR, h: hR, tick: tR, until: uR } = init()
  const target = gR.enemies[0]; gR.enemies = [target]; target.speed = 0; target.delay = 500; target.hp = target.max = 300
  target.x = target.home = 496; hR.x = 404; hR.d = 1; hR.wpn = 4; hR.ext = true
  tR(1, 'light'); uR(() => hR.act === 'idle')
  assert.equal(target.hp, 300, 'Short Split Twin Blades misses enemy 92px away')
  hR.x = 404; hR.wpn = 2; hR.ext = true; hR.sp = 96
  tR(1, 'light'); uR(() => hR.act === 'idle')
  assert.ok(target.hp < 300, 'Uncoiled Chain Flail accurately reaches enemy 92px away')

  // Church Hammer Kirk (wpn 3, ext=true): 2H Guard, Hyper-Armor, Shockwave & Shield Break
  const { g: gH, h: hH, tick: tH, until: uH } = init()
  const knight = gH.enemies.find(e => e.variant === 'knight' && !e.miniboss)
  gH.enemies = [knight]; knight.x = knight.home = 444; knight.d = -1; knight.speed = 0; knight.delay = 500; knight.hp = knight.max = 200
  hH.x = 400; hH.d = 1; hH.wpn = 3; hH.ext = true; hH.sp = 96
  tH(1, 'gun'); assert.equal(hH.act, 'guard', '2H Church Hammer enters Guard')
  uH(() => hH.act === 'idle')
  tH(1, 'light'); uH(() => hH.act === 'idle')
  assert.ok(knight.hp < 200 && knight.shieldBreak > 0, '2H Church Hammer crushes through Knight frontal shield')

  // Twin Blades Split (wpn 4, ext=true): rapid multiHit lands 2 strikes in a single swing
  const { g: gT, h: hT, tick: tT, until: uT } = init()
  const foe = gT.enemies[0]; gT.enemies = [foe]; foe.x = foe.home = 428; foe.speed = 0; foe.delay = 500; foe.hp = foe.max = 200
  hT.x = 400; hT.d = 1; hT.wpn = 4; hT.ext = true; hT.sp = 96
  tT(1, 'light'); uT(() => hT.act === 'idle')
  assert.equal(200 - foe.hp, 28, 'Twin Blades Split lands 2 rapid strikes (14 x 2 = 28) in one swing')
  assert.ok(foe.bleed >= 50, 'Twin Blades Split builds rapid bleed across dual strikes')
}

// 15. Earnable Armor Sets, Forging, Lamp Passives & Legacy Save Compatibility
{
  // Legacy save without armor/armors/forge/kills migrates cleanly
  const legacy = { levels: [0, 0, 0, 0], cycle: 0, rush: false, echoes: 500, lever: false, cleric: false, valen: false, malakor: false, lamp: 0, stain: null, ext: false, wpn: 0, musicBox: false, npcStep: 0, loot: [], runes: [], equipped: [] }
  const gLegacy = new Hunt(legacy)
  assert.equal(gLegacy.p.armor, 'hunter')
  assert.deepEqual(gLegacy.p.armors, ['hunter'])
  assert.deepEqual(gLegacy.p.forge, [0, 0, 0, 0, 0])
  assert.deepEqual(gLegacy.p.kills, {})

  // ARMORS export contract
  for (const [id, data] of Object.entries(ARMORS)) {
    assert.ok(id && typeof data.name === 'string' && typeof data.desc === 'string', `ARMORS.${id} has name & desc`)
  }

  // Earnable armor pickup, equipArmor API, and passive damage/HP/gun effects
  const { g, h, tick, saves } = init()
  assert.equal(g.equipArmor('charnel'), false, 'Cannot equip unowned armor')
  assert.equal(g.equipArmor('nonexistent'), false, 'Cannot equip invalid armor')
  const charnelLoot = g.pickups.find(l => l.armor === 'charnel')
  Object.assign(h, { x: charnelLoot.x, y: charnelLoot.y, offset: charnelLoot.offset, vy: 0 })
  tick(1, 'use')
  assert.ok(g.p.armors.includes('charnel'), 'Picking up armor adds it to g.p.armors')
  assert.equal(g.equipArmor('charnel'), true, 'equipArmor succeeds for owned armor')
  assert.equal(g.p.armor, 'charnel')
  assert.equal(saves.at(-1).armor, 'charnel', 'equipArmor persists save')
  h.hp = 100; h.ifr = 0; h.stepIfr = 0
  g.hurt(50, -1)
  assert.equal(h.hp, 56, 'Charnel Garb reduces incoming damage by 12% (50 -> 44)')

  // Inquisitor Plate adds +18 max HP
  g.p.armors.push('inquisitor')
  assert.equal(g.equipArmor('inquisitor'), true)
  assert.equal(stats(g.p).health, 118, 'Inquisitor Plate adds +18 max health')

  // Forging API: forgeCost, forgeWeapon, damage scaling, max rank cap
  const { g: gF, h: hF, events: evF } = init()
  const c0 = gF.forgeCost(0)
  assert.ok(Number.isInteger(c0) && c0 > 0, 'forgeCost returns positive integer')
  assert.equal(gF.forgeCost(-1), null); assert.equal(gF.forgeCost(5), null)
  gF.p.echoes = c0 - 1
  assert.equal(gF.forgeWeapon(0), false, 'Cannot forge without enough echoes')
  gF.p.echoes = 20000
  const eDummy = gF.enemies[0]; eDummy.hp = eDummy.max = 500; eDummy.awake = true; eDummy.speed = 0
  const baseHit = gF.hit(eDummy, 50, 4, 0, 'melee')
  assert.equal(gF.forgeWeapon(0), true)
  assert.equal(gF.p.forge[0], 1)
  assert.ok(evF.includes('forge'), 'forgeWeapon emits forge event')
  assert.ok(gF.forgeCost(0) > c0, 'Forge cost scales with rank')
  const forgedHit = gF.hit(eDummy, 50, 4, 0, 'melee')
  assert.ok(forgedHit > baseHit, `Forged weapon deals more melee damage (${forgedHit} > ${baseHit})`)
  while (gF.p.forge[0] < MAX_FORGE) assert.equal(gF.forgeWeapon(0), true)
  assert.equal(gF.forgeCost(0), null, 'Maxed weapon returns null forgeCost')
  assert.equal(gF.forgeWeapon(0), false, 'Cannot forge past MAX_FORGE')

  // Lamp passives: lit lanterns expand replenished vials & bullets
  const gLamp = new Hunt({ ...blank(), cleric: true, valen: true, lamp: 2 })
  assert.equal(gLamp.vials, 8, 'Lantern III grants +2 passive vials on start/rest')
  assert.equal(gLamp.bullets, 18, 'Lantern III grants +4 passive bullets on start/rest')
}

// 16. Unique Boss Desperation Moves, Destructible Scenery & Persistent Bestiary Kill Counts
{
  // All 3 bosses trigger unique desperation moves before death (Phase 2 <= 25% HP)
  for (const [bossType, expectedDesp, arenaX] of [['cleric', 'cataclysm', 2300], ['valen', 'frenzy', 3100], ['malakor', 'choir', 4050]]) {
    const { g, h, tick, events } = init()
    const b = g.enemies.find(e => e.type === bossType)
    g.enemies = [b]; g.graves = []
    b.awake = true; b.phase = 2; b.x = arenaX; b.delay = 0; b.hp = Math.round(b.max * 0.30)
    h.x = arenaX - 95; h.ifr = 999
    // Drop boss below 25% HP -> arms desperation
    g.hit(b, Math.round(b.max * 0.10), 4, 0, 'melee')
    assert.equal(b.desperationReady, true, `${bossType} arms desperation below 25% HP`)
    tick(6)
    assert.equal(b.attack?.desperation, expectedDesp, `${bossType} executes unique desperation move (${expectedDesp})`)
    assert.equal(b.desperationUsed, true, `${bossType} desperation triggers only once`)
    assert.ok(events.includes('desperation'), `${bossType} emits desperation event`)
    // Let desperation execute its signature payoff
    tick(b.attack.wind + 28)
    if (bossType === 'cleric') assert.ok(g.waves.length >= 2, 'Cleric Cataclysm sends twin shockwaves')
    if (bossType === 'valen') assert.ok(g.waves.length >= 1, 'Valen Frenzy finishes with crimson wave')
    if (bossType === 'malakor') assert.ok(g.pillars.length >= 4, 'Malakor Choir of Ruin summons multi-pillar barrage')
  }

  // Destructible scenery props: smashable by melee/pistol, emits 'scenery', grants drop
  const { g, h, tick, until, events } = init()
  g.enemies = []
  const crate = g.props.find(pr => pr.drop === 'echoes')
  const echoes0 = g.p.echoes
  h.x = crate.x - 28; h.y = crate.y; h.d = 1
  tick(1, 'heavy'); until(() => h.act === 'idle')
  assert.equal(crate.hp, 0, 'Heavy swing smashes destructible scenery crate')
  assert.ok(events.includes('scenery'), 'Breaking scenery emits scenery event')
  assert.ok(g.p.echoes > echoes0, 'Destroyed echo crate drops blood echoes')

  // Persistent bestiary kill counts keyed by variant || type
  const { g: gK, saves: sK } = init()
  const baseTorch = gK.enemies.find(e => e.type === 'torch' && !e.variant)
  const cantor = gK.enemies.find(e => e.variant === 'cantor')
  const knight = gK.enemies.find(e => e.variant === 'knight' && !e.miniboss)
  knight.shieldBreak = 99
  gK.hit(baseTorch, 999, 5, 0, 'melee')
  gK.hit(cantor, 999, 5, 0, 'melee')
  gK.hit(knight, 999, 5, 0, 'melee')
  assert.equal(gK.p.kills.torch, 1, 'Base enemy increments kills[type]')
  assert.equal(gK.p.kills.cantor, 1, 'Variant enemy increments kills[variant]')
  assert.equal(gK.p.kills.knight, 1, 'Knight variant increments kills["knight"]')
  assert.equal(sK.at(-1).kills.knight, 1, 'Kill counts persist in saved progress')
}

console.log('All combat, verticality, bullet-dash, hyper-armor, parry, perch, weapons, tradeoffs, bleed, guard/deflect, charged heavy, plunge, dash-attack, fire paper, runes, oil urns, loot, NPC/Music Box, Boss 3 Malakor, dialogue, world, boss-motion, audio, 3-Boss Rush, combat precision, variants, new weapons, armors, forging, boss desperation, destructible scenery, and bestiary tests passed.')
