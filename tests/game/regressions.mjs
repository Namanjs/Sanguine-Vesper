import test from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, blank, perches } from '../../src/game/hunt.js'

const makeHunt = (progress = blank()) => {
  const events = []
  const g = new Hunt(progress, e => events.push(e), () => {})
  const tick = (n = 1, action = null, x = 0, y = 0, holdHeavy = false) => {
    for (let i = 0; i < n; i++) {
      g.tick({ x, y, action: i === 0 ? action : null, holdHeavy })
    }
  }
  const until = (ok, max = 300) => {
    while (!ok() && max-- > 0) tick()
    assert.ok(ok())
  }
  return { g, h: g.h, tick, until, events }
}

// 1. Real ladder grounding & buffered actions (both ladders, both directions, mid-climb jumps, queued dodge/jump)
test('ladder exit requires real floor and clears stale buffered actions on grab', () => {
  // 1a. Mid-ladder jump at y=300 on far crypt ladder (x=1836) in every direction must land on real floor y=384, never bypass bosses
  for (const ladderX of [1082, 1836]) {
    for (const axis of [-1, 0, 1]) {
      const { g, h, tick } = makeHunt()
      g.enemies = []
      h.x = ladderX; h.y = 384; h.offset = 0; h.vy = 0
      tick(1, 'use')
      assert.equal(h.act, 'climb')
      while (h.y > 300) tick(1, null, 0, -1)
      assert.ok(h.y <= 300 && h.y > 232)
      tick(1, 'jump', axis, 0)
      assert.equal(h.act, 'idle')
      assert.equal(h.y, 384, `ladder ${ladderX} jump (axis=${axis}) converts to real aqueduct floor y=384`)
      assert.ok(h.offset > 0, 'starts airborne at matching elevation above y=384')
      assert.equal(g.isGrounded(), false, 'airborne after ladder jump')
      // Hold direction through fall until landing
      for (let i = 0; i < 90 && !g.isGrounded(); i++) tick(1, null, axis, 0)
      assert.equal(g.isGrounded(), true, 'lands on a real surface')
      assert.equal(h.y, 384, 'landed floor is real y=384')
      assert.ok(h.offset === 0 || g.platformAt() !== null, 'either floor offset=0 or a real platform')
      assert.ok(h.x >= 1082 && h.x <= 1836, `cannot escape crypt shaft walls past x=${h.x}`)
      // Walking right cannot skip past x=1836 into bosses
      tick(40, null, 1, 0)
      assert.ok(h.x <= 1836, 'blocked by crypt shaft east wall at y=384')
    }
  }

  // 1b. Grabbing either ladder with a queued step/jump must NOT launch onto a nonexistent floor
  for (const [ladderX, startY, yDir, endY] of [
    [1082, 232, 1, 384],
    [1082, 384, -1, 232],
    [1836, 232, 1, 384],
    [1836, 384, -1, 232]
  ]) {
    for (const queued of ['step', 'jump']) {
      const { g, h, tick } = makeHunt()
      g.enemies = []
      h.x = ladderX; h.y = startY; h.offset = 0; h.vy = 0
      // Simulate arriving with a buffered dodge/jump right as ladder is grabbed via Up/Down
      g.pending = { name: queued, life: 6 }
      tick(1, null, 0, yDir)
      assert.equal(h.act, 'climb', `queued ${queued} must not immediately eject off ladder ${ladderX} from y=${startY}`)
      assert.equal(g.pending, null, 'stale pending action cleared on ladder grab')
      for (let i = 0; i < 120 && h.act === 'climb'; i++) tick(1, null, 0, yDir)
      assert.equal(h.act, 'idle')
      assert.equal(h.y, endY, `completes climb cleanly to y=${endY}`)
      assert.equal(h.offset, 0)
      assert.equal(g.isGrounded(), true)
    }
  }

  // 1c. Defense-in-depth: nonexistent intermediate y is never considered grounded
  const { g, h } = makeHunt()
  h.act = 'idle'; h.x = 1836; h.y = 300; h.offset = 0; h.vy = 0
  assert.equal(g.isGrounded(), false, 'intermediate y=300 is not a real floor')
})

// 2. Dash attack corrects facing when crossing target, honors explicit reversal, preserves pass-through
test('dash attack connects across all 10 weapon forms when crossing while preserving pass-through and explicit reversal', () => {
  for (const wpn of [0, 1, 2, 3, 4]) {
    for (const ext of [false, true]) {
      // Repro from playtest-11: dist=56px from stationary troll, step age 10 + light
      const { g, h, tick } = makeHunt()
      h.wpn = wpn; h.ext = ext; h.y = 384; h.x = 1500 - 56; h.d = 1
      const troll = g.enemies.find(e => e.type === 'troll')
      troll.x = troll.home = 1500; troll.y = 384; troll.awake = true; troll.speed = 0; troll.delay = 999; troll.hp = troll.max = 500
      g.enemies = [troll]
      tick(1, 'step', 1); tick(10); tick(1, 'light', 0); tick(24)
      assert.ok(troll.hp < 500, `wpn ${wpn}:${ext ? 1 : 0} dashAttack connects at 56px`)
      // Forms that crossed the troll stay on the far side (pass-through preserved) and face back (-1)
      if (h.x > troll.x) assert.equal(h.d, -1, `wpn ${wpn}:${ext ? 1 : 0} faces crossed target`)

      // Close crossing (30px): every form crosses and turns to connect on the far side
      const close = makeHunt()
      close.h.wpn = wpn; close.h.ext = ext; close.h.y = 384; close.h.x = 1500 - 30; close.h.d = 1
      const t2 = close.g.enemies.find(e => e.type === 'troll')
      t2.x = t2.home = 1500; t2.y = 384; t2.awake = true; t2.speed = 0; t2.delay = 999; t2.hp = t2.max = 500
      close.g.enemies = [t2]
      close.tick(1, 'step', 1); close.tick(10); close.tick(1, 'light', 0); close.tick(24)
      assert.ok(t2.hp < 500, `wpn ${wpn}:${ext ? 1 : 0} dashAttack connects after crossing at 30px`)
      assert.ok(close.h.x > t2.x, `wpn ${wpn}:${ext ? 1 : 0} preserves pass-through at 30px`)
      assert.equal(close.h.d, -1, `wpn ${wpn}:${ext ? 1 : 0} faces back toward crossed troll at 30px`)
    }
  }

  // Pure forward quickstep without light preserves intentional pass-through and original facing
  {
    const { g, h, tick } = makeHunt()
    h.wpn = 0; h.ext = false; h.y = 384; h.x = 1500 - 40; h.d = 1
    const troll = g.enemies.find(e => e.type === 'troll')
    troll.x = troll.home = 1500; troll.y = 384; troll.awake = true; troll.speed = 0; troll.delay = 999
    g.enemies = [troll]
    tick(1, 'step', 1); tick(25)
    assert.ok(h.x > troll.x, 'quickstep passes through enemy to far side')
    assert.equal(h.d, 1, 'pure quickstep preserves original facing')
  }

  // Explicit reversal (holding opposite direction on dash-attack without crossing) is honored
  {
    const { g, h, tick } = makeHunt()
    h.wpn = 0; h.ext = false; h.y = 384; h.x = 1500 - 95; h.d = 1
    const troll = g.enemies.find(e => e.type === 'troll')
    troll.x = troll.home = 1500; troll.y = 384; troll.awake = true; troll.speed = 0; troll.delay = 999; troll.hp = troll.max = 500
    g.enemies = [troll]
    tick(1, 'step', 1); tick(10); tick(1, 'light', -1); tick(24)
    assert.equal(h.d, -1, 'explicit reversal turns dash-attack opposite quickstep direction')
    assert.equal(troll.hp, 500, 'explicit reversal swings away from uncrossed enemy ahead')
  }
})

// 3. Close crawler pistol aim, Cantor deflect attacker, recoil perch safety & visceral distance requirements
test('close crawler parry aim, Cantor chant 2H deflect kneel, and perch recoil safety', () => {
  // 3a. Standing pistol parry hits dog:crawler:bite at dist=28 across late leads (3, 4) and standard lead (10)
  for (const lead of [1, 3, 4, 10]) {
    const { g, h, tick } = makeHunt()
    h.wpn = 0; h.ext = false; h.y = 232; h.x = 560 - 28; h.d = 1
    const crawler = g.makeEnemy('dog', 560, 232, false, 'crawler')
    crawler.awake = true; crawler.d = -1; crawler.delay = 0
    g.enemies = [crawler]
    g.act(crawler, 'swing', 44, { kind: 'bite', wind: 20, span: 44, reach: 38, parryable: true, armor: false, low: true, dmg: 15, hit: false })
    const fireAt = 20 - lead
    for (let i = 0; i < 28; i++) tick(1, i === fireAt ? 'gun' : null)
    assert.equal(crawler.act, 'kneel', `dog:crawler:bite parried cleanly at dist=28, lead=${lead}`)
    assert.equal(h.hp, 100, `no bite damage taken on lead=${lead} parry`)
  }

  // 3b. 2H Perfect Deflect of Choir Cantor chant wave kneels the Cantor
  {
    const { g, h, tick } = makeHunt()
    h.wpn = 1; h.ext = true; h.y = 232; h.x = 560 - 48; h.d = 1
    const cantor = g.makeEnemy('torch', 560, 232, false, 'cantor')
    cantor.awake = true; cantor.d = -1; cantor.delay = 0; cantor.chantCd = 0
    g.enemies = [cantor]
    g.act(cantor, 'swing', 66, { kind: 'chant', wind: 36, span: 66, reach: 180, parryable: true, armor: false, low: false, dmg: 11, reverse: true, hit: false })
    // Wave spawns at age=36 at x=542, reaches h.x=512 (~4 ticks later -> tick 39). Guard at tick 35 -> age <= 9 on arrival.
    for (let i = 0; i < 46; i++) tick(1, i === 35 ? 'gun' : null)
    assert.equal(h.hp, 100, 'perfect deflect takes 0 damage from Cantor wave')
    assert.equal(cantor.act, 'kneel', '2H perfect deflect on Cantor chant wave kneels Cantor')
  }

  // 3c. Pistol parry on 46px stone perch keeps Hunter on the perch so visceral is immediately executable
  {
    const perch = perches[0] // x0: 763, x1: 809, offset: 32
    const { g, h, tick, until } = makeHunt()
    h.wpn = 0; h.ext = false; h.y = 232; h.x = perch.x0 + 3; h.offset = 32; h.vy = 0; h.d = 1
    const rifle = g.makeEnemy('rifle', 786, 232, false, null, { offset: 32 })
    rifle.awake = true; rifle.d = -1; rifle.delay = 0
    g.enemies = [rifle]
    g.act(rifle, 'swing', 46, { kind: 'bayonet', wind: 22, span: 46, reach: 42, parryable: true, armor: false, low: false, dmg: 14, hit: false })
    for (let i = 0; i < 20; i++) tick(1, i === 18 ? 'gun' : null)
    assert.equal(rifle.act, 'kneel', 'perched rifleman parried to kneel')
    until(() => h.act === 'idle', 30)
    assert.equal(h.offset, 32, 'pistol recoil does not drop Hunter off the perch')
    assert.ok(h.x >= perch.x0 && h.x <= perch.x1, 'Hunter stays within perch bounds')
    assert.equal(g.visceralTarget(), rifle, 'visceralTarget matches perched rifleman')
    assert.equal(g.executionReady(), rifle, 'executionReady matches perched rifleman')
    tick(1, 'light')
    assert.equal(h.act, 'execute', 'visceral executes immediately on perch')
  }

  // 3d. Normal ground distance requirements are retained: out-of-reach kneeling foe is not executable until stepping in
  {
    const { g, h } = makeHunt()
    const cleric = g.enemies.find(e => e.type === 'cleric')
    cleric.awake = true; g.act(cleric, 'kneel', 100)
    h.y = 232; h.offset = 0; h.d = 1; h.x = cleric.x - 65 // lim is 58
    assert.equal(g.visceralTarget(), undefined, 'beyond lim=58 is not a visceral target')
    assert.equal(g.executionReady(), undefined, 'executionReady is falsy beyond lim=58')
    h.x = cleric.x - 56
    assert.equal(g.visceralTarget(), cleric, 'within lim=58 is a visceral target')
    assert.equal(g.executionReady(), cleric, 'executionReady returns cleric within lim=58')
  }
})

// 4. Recent hurt input carry through first actionable tick without shortening stun or auto spam
test('recent input during hurt stun carries to exact first actionable tick without shortening stun or auto spam', () => {
  // 4a. Early Rally light pressed at hitTick + 3 fires on exact first actionable tick (normal 17-tick stun)
  {
    const { g, h, tick } = makeHunt()
    g.enemies = []
    h.x = 400; h.y = 232; h.d = 1
    g.hurt(20, -1) // stop=5 freeze, hurt span=17
    assert.equal(h.act, 'hurt')
    const startTime = g.time
    assert.ok(g.freeze >= 3)
    // Press light 3 ticks after hit (inside hitstop/early hurt)
    tick(3); tick(1, 'light')
    for (let i = 0; i < 30 && h.act === 'hurt'; i++) tick(1)
    assert.equal(h.act, 'swing', 'carried light executes on the exact first actionable tick')
    assert.equal(g.time - startTime, 17, 'full 17-tick hurt stun completes without shortening stun')
    assert.equal(g.pending, null, 'pending cleared after executing once (no auto spam)')
    // After swing finishes, hero returns to idle without repeating another swing
    for (let i = 0; i < 40; i++) tick(1)
    assert.equal(h.act, 'idle', 'no second unprompted swing after recovery')
  }

  // 4b. Early input during short flurry hurt stun (span=11) carries without shortening stun
  {
    const { g, h, tick } = makeHunt()
    g.enemies = []
    g.hurt(14, -1, false, 8) // customIfr<18 -> hurt span=11, stop=3
    const startTime = g.time
    tick(3); tick(1, 'light')
    for (let i = 0; i < 25 && h.act === 'hurt'; i++) tick(1)
    assert.equal(h.act, 'swing', 'carried light executes on first actionable tick of short stun')
    assert.equal(g.time - startTime, 11, 'full 11-tick short hurt stun completes before carried light fires')
  }

  // 4c. Pre-hit buffered input is cleared by hurt (no surprise auto-attack after getting hit)
  {
    const { g, h, tick } = makeHunt()
    g.enemies = []
    g.pending = { name: 'light', life: 8 }
    g.hurt(20, -1)
    assert.equal(g.pending, null, 'pre-hit buffer is cleared on hurt')
    tick(30)
    assert.equal(h.act, 'idle', 'does not auto-swing from pre-hit buffer')
  }

  // 4d. Carried hurt input that cannot pay stamina on first actionable tick expires cleanly (no delayed auto-spam)
  {
    const { g, h, tick } = makeHunt()
    g.enemies = []
    h.sp = 0; h.wait = 40
    g.hurt(20, -1)
    tick(3); tick(1, 'light')
    tick(25) // passes freeze + 17-tick stun while h.wait still keeps h.sp < lightCost
    assert.equal(h.act, 'idle')
    assert.equal(g.pending, null, 'unpayable carried hurt input expires on first actionable tick')
    h.wait = 0; tick(30) // stamina regenerates later
    assert.equal(h.act, 'idle', 'does not fire belatedly once stamina regenerates')
  }
})

// 5. Guard stamina never goes negative; low-stamina block clamps at 0 and guard-breaks
test('2H guard block never drops stamina negative and guard-breaks when SP < block cost', () => {
  // 5a. Start guard at 10 SP -> 0 SP -> standard block clamps SP to 0 and triggers guard-break hurt
  {
    const { g, h, tick } = makeHunt()
    g.enemies = []
    h.wpn = 1; h.ext = true; h.d = 1; h.sp = 10; h.wait = 40
    tick(1, 'gun')
    assert.equal(h.act, 'guard')
    assert.equal(h.sp, 0)
    tick(11) // age > 9 -> standard block window
    const res = g.hurt(30, -1, false, 32, null)
    assert.equal(res, 'block')
    assert.equal(h.sp, 0, 'stamina never drops below 0 on guard block')
    assert.equal(h.hp, 91, 'standard block still mitigates 70% damage')
    assert.equal(h.act, 'hurt', 'blocking with insufficient stamina (<14 SP) triggers guard break')
  }

  // 5b. Start guard at 10 SP -> Perfect Deflect (age <= 9) still negates 100% damage at 0 SP
  {
    const { g, h, tick } = makeHunt()
    g.enemies = []
    h.wpn = 1; h.ext = true; h.d = 1; h.sp = 10; h.wait = 40
    tick(1, 'gun')
    assert.equal(h.act, 'guard')
    const res = g.hurt(30, -1, false, 32, null)
    assert.equal(res, 'deflect')
    assert.equal(h.hp, 100)
    assert.equal(h.sp, 0)
  }

  // 5c. Blocking with >= 14 SP remaining does not guard-break and stays >= 0
  {
    const { g, h, tick } = makeHunt()
    g.enemies = []
    h.wpn = 1; h.ext = true; h.d = 1; h.sp = 24; h.wait = 40
    tick(1, 'gun') // 24 -> 14 SP
    assert.equal(h.sp, 14)
    tick(11)
    const res = g.hurt(30, -1, false, 32, null)
    assert.equal(res, 'block')
    assert.equal(h.sp, 0)
    assert.equal(h.act, 'guard', 'exact 14 SP absorbs block without guard-break')
  }
})

// 6. 2H Heavy shockwave does not double-hit same target, while preserving wave utility against distant foes
test('2H heavy shockwave avoids same-target stacking while hitting distant targets in a group', () => {
  for (const [wpn, expectedHeavy, expectedWave] of [
    [1, 94, 40],  // Greatblade Reliquary 2H vs troll
    [3, 125, 55]  // Church Hammer Kirk 2H vs troll (1.2x crush vs armored troll)
  ]) {
    // 6a. Same-target overlap distances (70, 85, 100px): exactly 1 hit (heavy blade only, no wave stack)
    for (const dist of [70, 85, 100]) {
      const { g, h, tick, events } = makeHunt()
      h.wpn = wpn; h.ext = true; h.y = 384; h.x = 1400; h.d = 1
      const troll = g.enemies.find(e => e.type === 'troll')
      troll.x = troll.home = 1400 + dist; troll.y = 384; troll.awake = true; troll.speed = 0; troll.delay = 999; troll.hp = troll.max = 500
      g.enemies = [troll]
      tick(1, 'heavy'); tick(60)
      const dmgEvents = events.filter(ev => ev.type === 'dmg' && !ev.player)
      assert.equal(dmgEvents.length, 1, `wpn ${wpn} 2H heavy hits troll once at dist=${dist}`)
      assert.equal(500 - troll.hp, expectedHeavy, `wpn ${wpn} 2H heavy deals ${expectedHeavy} (no shockwave double-hit) at dist=${dist}`)
    }

    // 6b. Group utility: primary target at 80px takes heavy hit once, secondary target at 150px takes shockwave hit
    const { g, h, tick } = makeHunt()
    h.wpn = wpn; h.ext = true; h.y = 384; h.x = 1350; h.d = 1
    const front = g.makeEnemy('troll', 1350 + 80, 384)
    const back = g.makeEnemy('troll', 1350 + 150, 384)
    for (const e of [front, back]) { e.awake = true; e.speed = 0; e.delay = 999; e.hp = e.max = 500 }
    g.enemies = [front, back]
    tick(1, 'heavy'); tick(65)
    assert.equal(500 - front.hp, expectedHeavy, `wpn ${wpn} 2H front target takes heavy only`)
    assert.equal(500 - back.hp, expectedWave, `wpn ${wpn} 2H distant target takes shockwave utility hit`)
  }
})

// 7. Split Twin Blades (4:1) aerial damage restored relative to Linked (4:0)
test('Split Twin Blades aerial light and heavy match full twin-blade damage', () => {
  const measureAir = (ext, action) => {
    const { g, h, tick } = makeHunt()
    h.wpn = 4; h.ext = ext; h.y = 384; h.x = 1500 - 38; h.d = 1
    const troll = g.enemies.find(e => e.type === 'troll')
    troll.x = troll.home = 1500; troll.y = 384; troll.awake = true; troll.speed = 0; troll.delay = 999; troll.hp = troll.max = 500
    g.enemies = [troll]
    tick(1, 'jump'); tick(11); tick(1, action); tick(35)
    return 500 - troll.hp
  }
  const linkedLight = measureAir(false, 'light')
  const splitLight = measureAir(true, 'light')
  const linkedHeavy = measureAir(false, 'heavy')
  const splitHeavy = measureAir(true, 'heavy')

  assert.equal(linkedLight, 18)
  assert.equal(splitLight, 28, 'Split airLight restores full 2x14=28 damage (stronger than Linked 18)')
  assert.equal(linkedHeavy, 42)
  assert.equal(splitHeavy, 52, 'Split airHeavy restores full 2x26=52 damage (stronger than Linked 42)')
})

// 8. Safe NPC dialogue at Red Lantern & Crypt Passage Gate return prompt access
test('Red Lantern NPC dialogue protects stationary reader and Crypt Passage Gate keeps return prompt reachable', () => {
  // 8a. Standing at Red Lantern window reading dialogue keeps Central Alley Torch Mob from interrupting
  {
    const { g, h, tick } = makeHunt()
    const torch = g.enemies[0]
    assert.equal(torch.type, 'torch')
    h.x = 278; h.y = 232; h.d = 1
    tick(1, 'use')
    assert.equal(g.dialogue?.speaker, 'Window of Central Alley')
    // Stand still for 180 ticks while dialogue is open
    tick(180)
    assert.equal(h.hp, 100, 'Torch Mob does not attack Hunter reading Red Lantern dialogue')
    assert.equal(torch.awake, false, 'Torch Mob stays de-aggroed during stationary NPC dialogue')
    // Once Hunter walks away from window toward Torch Mob, aggro resumes normally
    tick(50, null, 1)
    assert.equal(torch.awake, true, 'aggro resumes normally when walking away from NPC window')
  }

  // 8b. Unlocked Crypt Passage Gate lands inside interactable radius on both sides with clear prompts
  {
    const p = blank(); p.lever = true
    const { g, h, tick } = makeHunt(p)
    g.enemies = []
    h.x = 210; h.y = 232
    const qWest = g.interactable()
    assert.equal(qWest?.id, 'gate')
    assert.match(qWest.label, /Aqueduct/i)
    tick(1, 'use')
    assert.ok(Math.abs(h.x - 1880) < 27, 'lands inside east gate interactable radius without stepping back')
    const qEast = g.interactable()
    assert.equal(qEast?.id, 'gate', 'east gate return prompt is immediately available')
    assert.match(qEast.label, /Return/i)
    tick(1, 'use')
    assert.ok(Math.abs(h.x - 210) < 27, 'lands inside west gate interactable radius without stepping back')
    assert.equal(g.interactable()?.id, 'gate', 'west gate prompt is immediately available on return')
  }
})

// 9. Preserve intentional forward-dash collision into enemy projectiles
test('forward quickstep into enemy bullets still takes intentional damage (dashingInto preserved)', () => {
  const { g, h, tick } = makeHunt()
  g.enemies = []
  h.x = 400; h.y = 232; h.d = 1
  tick(1, 'step', 1)
  assert.ok(h.stepIfr > 0, 'step i-frames active')
  g.darts.push({ x: h.x + 14, y: 205, vx: -6, vy: 0, life: 20, dmg: 17 })
  tick(3)
  assert.ok(h.hp < 100, 'dashing forward into oncoming projectile still deals damage')
})
