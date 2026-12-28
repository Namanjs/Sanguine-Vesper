import assert from 'node:assert/strict'
import { Hunt, blank, stats } from '../../src/game/hunt.js'
import {
  DISTRICTS, RELICS, MERCHANT_STOCK,
  ROOM_MIN_X, ROOM_MAX_X, ROOM_GROUND_Y, EXIT_X, BACK_X, SIDE_X, STAR_TARGET,
  blankDistricts, sanitizeDistricts, canExitDistrict, hasRelic
} from '../../src/game/districts.js'

function makeGame(progress = blank()) {
  const events = []
  const saves = []
  const travelSnapshots = []
  const g = new Hunt(progress, e => {
    events.push(e)
    if (e.type === 'travel') {
      travelSnapshots.push({
        room: g.room,
        x: g.h.x,
        y: g.h.y,
        platforms: g.roomPlatforms.length,
        objects: g.roomObjects.length
      })
    }
  }, p => saves.push(structuredClone(p)))
  const tick = (n = 1, action = null, x = 0, y = 0) => {
    for (let i = 0; i < n; i++) g.tick({ x, y, action: i === 0 ? action : null })
  }
  const until = (ok, max = 400) => {
    while (!ok() && max-- > 0) tick()
    assert.ok(ok(), 'condition timed out')
  }
  return { g, h: g.h, tick, until, events, saves, travelSnapshots }
}

// 1. Contract, initial state, JSON persistence & sanitization
{
  assert.equal(DISTRICTS.length, 5)
  assert.deepEqual(
    DISTRICTS.map(d => [d.enter.x, d.enter.y]),
    [[489, 232], [1580, 384], [1960, 232], [3460, 232], [3660, 232]],
    'All 5 district entrance coordinates match specification'
  )

  const { g } = makeGame()
  assert.equal(g.room, -1)
  assert.deepEqual(g.roomPlatforms, [])
  assert.deepEqual(g.roomObjects, [])
  assert.equal(g.waterDepth, 0)
  assert.deepEqual(JSON.parse(JSON.stringify(g.p.districts)), g.p.districts, 'g.p.districts is JSON-persistable')

  // Legacy / malformed save sanitization
  const sanEmpty = sanitizeDistricts(null)
  assert.deepEqual(sanEmpty, blankDistricts())
  const sanBad = sanitizeDistricts({
    visited: [1, 0],
    relics: ['chalice', 'bogus', 'chalice'],
    walls: ['ossuary-wall', 'invalid'],
    puzzles: { basilicaDrain: 1, dials: [2, 2, 2] },
    merchantIdx: -1
  })
  assert.deepEqual(sanBad.visited, [true, false, false, false, false])
  assert.deepEqual(sanBad.relics, ['chalice'])
  assert.deepEqual(sanBad.walls, ['ossuary-wall'])
  assert.equal(sanBad.puzzles.observatoryAligned, true)
  assert.equal(sanBad.merchantIdx, MERCHANT_STOCK.length - 1)
}

// 2. All 5 exterior entrances via F, no conflict with naveCache, isolation inside rooms, travel after changes
{
  const p = blank()
  p.cleric = true
  p.valen = true
  const { g, h, tick, travelSnapshots } = makeGame(p)

  // Verify no conflict between Room 3 door (3460) and naveCache (3490)
  Object.assign(h, { x: 3490, y: 232, offset: 0, vy: 0 })
  assert.equal(g.interactable()?.id, 'loot', 'Standing at 3490 prioritizes naveCache pickup')
  Object.assign(h, { x: 3460, y: 232, offset: 0, vy: 0 })
  assert.equal(g.interactable()?.id, 'districtEnter')
  assert.equal(g.interactable()?.room, 3, 'Standing at 3460 cleanly targets Room 3 door')

  // Kill one campaign mob before entering to prove campaign state persists across room visit
  const firstMob = g.enemies[0]
  g.hit(firstMob, 999, 5, 0, 'melee')
  g.freeze = 0
  const campaignEnemyCount = g.enemies.length
  const campaignPropsCount = g.props.length

  for (let i = 0; i < 5; i++) {
    const { x, y } = DISTRICTS[i].enter
    Object.assign(h, { x, y, offset: 0, vy: 0, act: 'idle' })
    const q = g.interactable()
    assert.equal(q?.id, 'districtEnter', `Entrance F interactable exists for room ${i}`)
    assert.equal(q?.room, i)

    const beforeTravels = travelSnapshots.length
    tick(1, 'use')
    assert.equal(g.room, i, `Entered room ${i}`)
    assert.equal(travelSnapshots.length, beforeTravels + 1, `Entering room ${i} emits travel`)
    assert.equal(travelSnapshots.at(-1).room, i, 'travel emitted AFTER g.room updated')
    assert.ok(travelSnapshots.at(-1).objects > 0, 'travel emitted AFTER roomObjects built')
    assert.ok(travelSnapshots.at(-1).platforms > 0, 'travel emitted AFTER roomPlatforms built')

    // Complete campaign isolation inside room
    assert.equal(g.graves.length, 0, 'no campaign graves inside room')
    assert.equal(g.urns.length, 0, 'no campaign urns inside room')
    assert.equal(g.props.length, 0, 'no campaign props inside room')
    assert.equal(g.pickups.length, 0, 'no campaign pickups inside room')
    assert.equal(h.y, ROOM_GROUND_Y, 'room ground is y=232')
    assert.ok(h.x >= ROOM_MIN_X && h.x <= ROOM_MAX_X, 'player spawned inside 32..976')

    // Every roomPlatform matches campaign platforms schema
    for (const pl of g.roomPlatforms) {
      assert.ok(pl.x0 >= ROOM_MIN_X && pl.x1 <= ROOM_MAX_X && pl.x1 > pl.x0)
      assert.equal(pl.y, ROOM_GROUND_Y)
      assert.ok(pl.offset > 0 && typeof pl.kind === 'string')
    }
    // Every roomObject has {kind,x,y,offset,label} in world coords
    for (const obj of g.roomObjects) {
      assert.equal(typeof obj.kind, 'string')
      assert.ok(Number.isFinite(obj.x) && Number.isFinite(obj.y) && Number.isFinite(obj.offset))
      assert.equal(typeof obj.label, 'string')
    }

    // Room bounds clamping (32..976)
    h.x = 10; h.x = g.clampPlayerX(h.x); assert.equal(h.x, ROOM_MIN_X)
    h.x = 1200; h.x = g.clampPlayerX(h.x); assert.equal(h.x, ROOM_MAX_X)

    // No campaign NPC at x=278 or Lantern I at x=94 inside rooms
    Object.assign(h, { x: 278, y: 232, offset: 0, vy: 0 })
    assert.notEqual(g.interactable()?.id, 'npc', 'Campaign NPC does not bleed into rooms')
    Object.assign(h, { x: 94, y: 232, offset: 0, vy: 0 })
    assert.notEqual(g.interactable()?.id, 'rest', 'Campaign Lantern I does not bleed into rooms')

    // Exit via F at x=64
    Object.assign(h, { x: EXIT_X, y: 232, offset: 0, vy: 0 })
    assert.equal(g.interactable()?.id, 'roomExit')
    tick(1, 'use')
    assert.equal(g.room, -1, `Exited room ${i} back to campaign`)
    assert.equal(travelSnapshots.at(-1).x, x)
    assert.equal(travelSnapshots.at(-1).y, y)
    assert.ok(Math.abs(h.x - x) < 12 && h.y === y)
    assert.equal(travelSnapshots.at(-1).room, -1, 'travel emitted AFTER returning to campaign')
    assert.equal(g.roomPlatforms.length, 0)
    assert.equal(g.roomObjects.length, 0)
    assert.equal(g.waterDepth, 0)
  }

  // Verify campaign state stayed intact
  assert.equal(g.enemies.length, campaignEnemyCount)
  assert.equal(g.enemies[0].hp, 0, 'Killed campaign enemy stayed dead after visiting rooms')
  assert.equal(g.props.length, campaignPropsCount)

  // Boss Rush cannot enter district doors
  const rush = makeGame(blank(0, true))
  Object.assign(rush.h, { x: 489, y: 232, offset: 0, vy: 0 })
  assert.equal(rush.g.interactable(), null, 'Boss Rush disables district doors')
  assert.equal(rush.g.enterRoom(0), false)
}

// 3. Room 0 (Drowned Basilica): cycling water, high-tide hazard vs vertical platforms, sluice wheel, chalice relic, completion -> side door
{
  const { g, h, tick, until } = makeGame()
  Object.assign(h, { x: 489, y: 232, offset: 0 })
  tick(1, 'use')
  assert.equal(g.room, 0)

  // Water cycles from low (~6) up to high (~44) and back
  let minDepth = Infinity, maxDepth = 0
  g.enemies = [] // isolate tide check temporarily
  h.x = 100 // dry steps near entrance
  for (let i = 0; i < 420; i++) {
    tick()
    minDepth = Math.min(minDepth, g.waterDepth)
    maxDepth = Math.max(maxDepth, g.waterDepth)
  }
  assert.ok(minDepth <= 8 && maxDepth >= 40, `Water depth cycles cleanly (${minDepth}..${maxDepth}px)`)

  // Re-enter fresh with enemies for full room test
  g.exitRoom()
  Object.assign(h, { x: 489, y: 232, offset: 0 })
  tick(1, 'use')
  assert.equal(g.enemies.length, 3, 'Drowned Basilica spawns 3 enemies using existing rigs')

  // Wait until high tide (waterDepth >= 34)
  until(() => g.waterDepth >= 34, 300)
  // Standing on raised stone platform keeps hunter completely safe from high tide
  const plat0 = g.roomPlatforms[0]
  Object.assign(h, { x: plat0.x0 + 20, y: 232, offset: plat0.offset, vy: 0, hp: 100, ifr: 0 })
  assert.equal(g.isGrounded(), true, 'Hunter stands cleanly on roomPlatform')
  // Keep enemies asleep far away while verifying tide safety
  for (const e of g.enemies) e.delay = 999
  tick(50)
  assert.equal(h.hp, 100, 'Raised roomPlatform protects Hunter from high tide')

  // Standing submerged on ground during high tide takes chill damage
  until(() => g.waterDepth >= 34, 450)
  Object.assign(h, { x: 265, y: 232, offset: 0, vy: 0, hp: 100, ifr: 0 })
  tick(55)
  assert.ok(h.hp < 100, 'High tide damages submerged Hunter on ground floor')

  // Jump onto room platform with ordinary jump + drop through with Down+Jump
  Object.assign(h, { x: plat0.x0 + 30, y: 232, offset: 0, vy: 0, act: 'idle', ifr: 999 })
  tick(1, 'jump')
  tick(30)
  assert.equal(h.offset, plat0.offset, 'Jump lands solidly on Room 0 platform')
  tick(1, 'jump', 0, 1)
  tick(25)
  assert.equal(h.offset, 0, 'Down+Jump drops cleanly off Room 0 platform')

  // Side door locked before completion
  Object.assign(h, { x: SIDE_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 0, 'Side door at x=938 stays locked before completing room')

  // Claim Sunken Chalice relic on upper choir ledge
  const chalice = g.roomObjects.find(o => o.kind === 'relic')
  const vials0 = g.vials
  Object.assign(h, { x: chalice.x, y: 232, offset: chalice.offset, vy: 0 })
  tick(1, 'use')
  assert.ok(hasRelic(g.p, 'chalice'), 'Sunken Chalice relic collected')
  assert.equal(g.vials, vials0 + 1, 'Sunken Chalice expands Blood Vial cap')
  // Chalice boosts vial heal from 49% to 55%
  h.hp = 20; h.ifr = 999
  tick(1, 'heal'); until(() => h.act === 'idle')
  assert.equal(h.hp, 75, 'Sunken Chalice increases Blood Vial heal potency (+55 HP)')

  // Turn Sluice Wheel -> permanently drains water to 6px
  const sluice = g.roomObjects.find(o => o.id === 'basilica-sluice')
  Object.assign(h, { x: sluice.x, y: 232, offset: sluice.offset, vy: 0 })
  tick(1, 'use')
  assert.equal(g.p.districts.puzzles.basilicaDrain, true)
  assert.equal(g.waterDepth, 6, 'Sluice wheel permanently drains basilica water')
  tick(180)
  assert.equal(g.waterDepth, 6, 'Drained water no longer surges')

  // Defeat all basilica guardians -> Room 0 completes & side door unlocks!
  for (const e of g.enemies) g.hit(e, 9999, 6, 0, 'execute')
  g.freeze = 0; tick(2)
  assert.equal(g.p.districts.cleared[0], true, 'Room 0 marked cleared')
  const side0 = g.roomObjects.find(o => o.kind === 'sideDoor')
  assert.equal(side0.locked, false, 'Room 0 side door unlocked after completion')

  // Traverse side door x=938 -> Room 1 (Ossuary)
  Object.assign(h, { x: SIDE_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 1, 'Interconnected side door enters Room 1 (Ossuary)')
  assert.equal(g.waterDepth, 0, 'Water depth resets to 0 outside Room 0')
}

// 4. Room 1 (Ossuary): Bone maze verticality, Hidden Breakable Wall blocking & smashing, stash, Marrow relic -> Room 2
{
  const { g, h, tick, until } = makeGame()
  g.enterRoom(1)
  assert.equal(g.room, 1)

  const wall = g.roomObjects.find(o => o.id === 'ossuary-wall')
  assert.ok(wall && !wall.broken)

  // Intact breakable wall physically blocks movement on ground floor
  Object.assign(h, { x: 680, y: 232, offset: 0, vy: 0, d: 1 })
  assert.ok(g.clampPlayerX(740) < wall.x, 'Intact ossuary bone wall blocks ground passage')

  // Upper bone maze platform (offset=68) clears right OVER the wall (h=64)
  Object.assign(h, { x: 680, y: 232, offset: 68, vy: 0 })
  assert.equal(g.clampPlayerX(740), 740, 'Upper bone maze catwalk passes cleanly over breakable wall')

  // Smash the hidden breakable wall with melee attacks
  for (const e of g.enemies) e.delay = 999
  Object.assign(h, { x: 682, y: 232, offset: 0, vy: 0, d: 1, act: 'idle', sp: 96 })
  tick(1, 'heavy'); until(() => h.act === 'idle')
  assert.equal(wall.hp, 1, 'Heavy melee damages hidden breakable wall by 2')
  h.sp = 96
  tick(1, 'light'); until(() => h.act === 'idle')
  assert.equal(wall.broken, true, 'Hidden breakable wall shatters at 0 HP')
  assert.ok(g.p.districts.walls.includes('ossuary-wall'), 'Broken wall persists in g.p.districts.walls')
  assert.equal(g.clampPlayerX(760), 760, 'Hunter can walk through shattered wall')

  // Collect hidden stash & Marrow Reliquary relic
  const stash = g.roomObjects.find(o => o.id === 'ossuary-stash')
  const echoesBefore = g.p.echoes, papersBefore = g.papers
  Object.assign(h, { x: stash.x, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.p.echoes, echoesBefore + stash.echoes)
  assert.equal(g.papers, papersBefore + stash.paper)

  const marrow = g.roomObjects.find(o => o.kind === 'relic')
  Object.assign(h, { x: marrow.x, y: 232, offset: marrow.offset, vy: 0 })
  tick(1, 'use')
  assert.ok(hasRelic(g.p, 'marrow'), 'Marrow Reliquary collected')

  // Marrow passive (+15% posture damage) works in combat
  const knight = g.enemies.find(e => e.variant === 'knight')
  assert.ok(knight)
  knight.shieldBreak = 99
  knight.poise = 0
  g.hit(knight, 10, 4, 20, 'melee')
  assert.ok(knight.poise >= 23, `Marrow Reliquary boosts melee posture damage (poise=${knight.poise})`)

  // Defeat all Ossuary enemies -> Room 1 cleared -> side door opens to Room 2
  for (const e of g.enemies) { e.shieldBreak = 99; g.hit(e, 9999, 6, 0, 'execute') }
  g.freeze = 0; tick(2)
  assert.equal(g.p.districts.cleared[1], true)
  Object.assign(h, { x: SIDE_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 2, 'Side door advances from Room 1 to Room 2 (Clockwork Monastery)')
}

// 5. Room 2 (Clockwork Monastery): rotating gears, swinging blade hazard + dodge, brake lever, Escapement relic -> Room 3
{
  const { g, h, tick, until, travelSnapshots } = makeGame()
  g.enterRoom(2)
  assert.equal(g.room, 2)
  for (const e of g.enemies) e.delay = 999

  const gear = g.roomObjects.find(o => o.kind === 'gear')
  const blade = g.roomObjects.find(o => o.id === 'blade-1')
  assert.ok(gear && blade && blade.active)
  const a0 = gear.angle, x0 = blade.tipX
  tick(10)
  assert.notEqual(gear.angle, a0, 'Clockwork gears rotate each tick')
  assert.notEqual(blade.tipX, x0, 'Swinging blade updates world tip coordinates each tick')
  assert.equal(blade.x, blade.tipX)
  assert.equal(blade.y - blade.offset, blade.tipY, 'Blade world y - offset matches tipY')

  // Swinging blade hits stationary hunter when swinging through bottom arc
  Object.assign(h, { x: blade.pivotX, y: 232, offset: 0, vy: 0, hp: 100, ifr: 0, stepIfr: 0 })
  until(() => h.hp < 100, 160)
  assert.ok(h.hp < 100, 'Active swinging blade damages Hunter on contact')
  until(() => h.act === 'idle' && g.freeze === 0, 60)

  // Quickstep i-frames dodge cleanly through the swinging blade
  Object.assign(h, { x: 100, y: 232, offset: 0, vy: 0, act: 'idle' })
  until(() => Math.abs(blade.tipX - blade.pivotX) < 12, 160)
  Object.assign(h, { x: blade.pivotX - 18, y: 232, offset: 0, vy: 0, hp: 100, ifr: 0, sp: 96, d: 1, act: 'idle' })
  tick(1, 'step', 1)
  assert.equal(h.act, 'step')
  tick(8)
  assert.equal(h.hp, 100, 'Quickstep i-frames dodge cleanly through swinging blade')
  until(() => h.act === 'idle', 40)

  // Pull Clockwork Brake lever -> stops gears & blades permanently
  const brake = g.roomObjects.find(o => o.id === 'clockwork-brake')
  Object.assign(h, { x: brake.x, y: 232, offset: brake.offset, vy: 0, hp: 100, ifr: 0 })
  tick(1, 'use')
  assert.equal(g.p.districts.puzzles.clockworkBrake, true)
  assert.equal(blade.active, false, 'Clockwork brake halts swinging blades')
  const haltedAngle = gear.angle
  tick(15)
  assert.equal(gear.angle, haltedAngle, 'Gears remain halted after pulling brake')
  Object.assign(h, { x: blade.pivotX, y: 232, offset: 0, vy: 0, hp: 100, ifr: 0 })
  tick(30)
  assert.equal(h.hp, 100, 'Halted blade deals no damage')

  // Brass Escapement relic increases stamina regen
  const esc = g.roomObjects.find(o => o.kind === 'relic')
  h.sp = 10; h.wait = 0
  tick(1)
  const regenBefore = h.sp - 10
  Object.assign(h, { x: esc.x, y: 232, offset: esc.offset, vy: 0 })
  tick(1, 'use')
  assert.ok(hasRelic(g.p, 'escapement'))
  h.sp = 10; h.wait = 0
  tick(1)
  assert.ok(h.sp - 10 > regenBefore, 'Brass Escapement boosts stamina regeneration')

  // Clear Room 2 -> enter Room 3 via side door (BEFORE defeating Cleric/Valen!)
  for (const e of g.enemies) g.hit(e, 9999, 6, 0, 'execute')
  g.freeze = 0; tick(2)
  assert.equal(g.p.districts.cleared[2], true)
  Object.assign(h, { x: SIDE_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 3, 'Entered Room 3 (Garden of Martyrs) via Room 2 side door')

  // 6. Boss-skip gate on late exit (Room 3 exit at x=64 blocked while Cleric/Valen alive!)
  assert.equal(canExitDistrict(g.p, 3), false)
  const exit3 = g.roomObjects.find(o => o.kind === 'exitDoor')
  assert.equal(exit3.locked, true, 'Room 3 exterior exit is locked before bosses defeated')
  Object.assign(h, { x: EXIT_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 3, 'Cannot use Room 3 exit to skip Cleric & Valen!')

  // Backtrack door at x=116 prevents softlock when late exit is gated
  Object.assign(h, { x: BACK_X, y: 232, offset: 0, vy: 0 })
  assert.equal(g.interactable()?.id, 'roomBack')
  tick(1, 'use')
  assert.equal(g.room, 2, 'Back door safely returns to Room 2 without softlock')

  // Return to Room 3 via Room 2 side door to test Garden mechanics
  Object.assign(h, { x: SIDE_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 3)

  // Thorn flower blooms & hurts hunter; slashing wilts it safely
  for (const e of g.enemies) e.delay = 999
  const fl = g.roomObjects.find(o => o.id === 'flower-1')
  until(() => fl.state === 'bloom', 260)
  Object.assign(h, { x: fl.x, y: 232, offset: 0, vy: 0, hp: 100, ifr: 0, stepIfr: 0 })
  tick(2)
  assert.ok(h.hp < 100, 'Blooming Martyr Briar flower damages Hunter on ground')
  until(() => h.act === 'idle' && g.freeze === 0, 60)

  // Slash flower to wilt it
  Object.assign(h, { x: fl.x - 24, y: 232, offset: 0, vy: 0, d: 1, act: 'idle', sp: 96, ifr: 999 })
  tick(1, 'light')
  assert.equal(h.act, 'swing')
  until(() => h.act === 'idle')
  assert.equal(fl.state, 'wilted', 'Slashing thorn flower wilts it')

  // Pale Martyr Lily restores +25 HP
  const lily = g.roomObjects.find(o => o.id === 'flower-lily')
  Object.assign(h, { x: lily.x, y: 232, offset: lily.offset, vy: 0, hp: 60 })
  tick(1, 'use')
  assert.equal(h.hp, 85, 'Pale Martyr Lily heals +25 HP')

  // Hidden Vine Wall hides Hidden Merchant on upper alcove
  const gWall = g.roomObjects.find(o => o.id === 'garden-wall')
  assert.ok(gWall && !gWall.broken)
  Object.assign(h, { x: 260, y: 232, offset: 70, vy: 0, d: -1 })
  assert.ok(g.clampPlayerX(180) > gWall.x, 'Intact vine wall blocks reaching hidden merchant')
  // Smash vine wall
  h.sp = 96; tick(1, 'heavy'); until(() => h.act === 'idle')
  assert.equal(gWall.broken, true, 'Heavy strike breaks overgrown vine wall')

  // Interact with Hidden Merchant: cycle with Down+F, buy with F
  const merch = g.roomObjects.find(o => o.kind === 'merchant')
  assert.equal(merch.revealed, true)
  Object.assign(h, { x: merch.x, y: 232, offset: merch.offset, vy: 0, act: 'idle' })
  assert.equal(g.interactable(false)?.id, 'merchantBuy')
  assert.equal(g.interactable(true)?.id, 'merchantCycle')
  g.p.echoes = 2000
  const maxHpBefore = stats(g.p).health
  tick(1, 'use') // buys index 0 = Apothecary's Tonic (400 echoes, +12 max HP)
  assert.equal(g.p.districts.tonic, true)
  assert.equal(stats(g.p).health, maxHpBefore + 12, 'Apothecary Tonic permanently adds +12 max HP')
  assert.equal(g.p.echoes, 1600)
  // Duplicate unique tonic rejected
  tick(1, 'use')
  assert.equal(g.p.echoes, 1600, 'Unique Apothecary Tonic cannot be purchased twice')
  // Cycle to Fire Paper x2 with Down+F and buy with F
  const papers0 = g.papers
  tick(1, 'use', 0, 1)
  assert.equal(g.p.districts.merchantIdx, 1)
  tick(1, 'use', 0, 0)
  assert.equal(g.papers, papers0 + 2, 'Purchased Fire Paper x2 from hidden merchant')

  // Crown of Martyrs relic + Room 3 completion -> Room 4
  const crown = g.roomObjects.find(o => o.kind === 'relic')
  Object.assign(h, { x: crown.x, y: 232, offset: crown.offset, vy: 0 })
  tick(1, 'use')
  assert.ok(hasRelic(g.p, 'thornCrown'))
  for (const e of g.enemies) g.hit(e, 9999, 6, 0, 'execute')
  g.freeze = 0; tick(2)
  assert.equal(g.p.districts.cleared[3], true)
  Object.assign(h, { x: SIDE_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 4, 'Entered Room 4 (Observatory) via Room 3 side door')

  // 7. Room 4 (Observatory): Boss-skip gate, Star Alignment puzzle, Pale Astrolabe relic, Grand Circuit Loop -> Room 0
  // Still blocked from exiting to 3660 before beating Cleric & Valen!
  Object.assign(h, { x: EXIT_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 4, 'Cannot use Observatory exit to skip Cleric & Valen!')

  // Pale Astrolabe relic is sealed before star alignment
  const astro = g.roomObjects.find(o => o.kind === 'relic')
  assert.equal(astro.locked, true)
  Object.assign(h, { x: astro.x, y: 232, offset: astro.offset, vy: 0 })
  tick(1, 'use')
  assert.equal(hasRelic(g.p, 'astrolabe'), false, 'Pale Astrolabe cannot be claimed before aligning stars')

  // Rotate all 3 Star Dials to Zenith (STAR_TARGET = 2)
  for (const e of g.enemies) e.delay = 999
  for (let i = 0; i < 3; i++) {
    const dial = g.roomObjects.find(o => o.kind === 'starDial' && o.index === i)
    Object.assign(h, { x: dial.x, y: 232, offset: dial.offset, vy: 0, act: 'idle' })
    let guard = 0
    while (g.p.districts.puzzles.dials[i] !== STAR_TARGET && guard++ < 5) {
      tick(1, 'use')
    }
    assert.equal(g.p.districts.puzzles.dials[i], STAR_TARGET)
  }
  assert.equal(g.p.districts.puzzles.observatoryAligned, true, 'All 3 dials aligned solves Observatory puzzle')
  const orrery = g.roomObjects.find(o => o.kind === 'orrery')
  assert.equal(orrery.solved, true)
  assert.equal(astro.locked, false, 'Star Alignment unseals Pale Astrolabe relic')

  // Claim Pale Astrolabe (+12% melee & pistol damage)
  const basePower = stats(g.p).power, baseGun = stats(g.p).gun
  Object.assign(h, { x: astro.x, y: 232, offset: astro.offset, vy: 0 })
  tick(1, 'use')
  assert.ok(hasRelic(g.p, 'astrolabe'))
  assert.ok(stats(g.p).power > basePower && stats(g.p).gun > baseGun, 'Pale Astrolabe boosts melee & pistol stats')

  // Clear Observatory enemies -> unlocks Grand Circuit Loop (Room 4 -> Room 0)
  for (const e of g.enemies) { e.shieldBreak = 99; g.hit(e, 9999, 6, 0, 'execute') }
  g.freeze = 0; tick(2)
  assert.equal(g.p.districts.cleared[4], true)
  Object.assign(h, { x: SIDE_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, 0, 'Observatory side door loops cleanly back to Room 0 (Drowned Basilica)')
  assert.equal(g.enemies.length, 3, 'Uncleared Room 0 spawns its full encounter when reached via loop')

  // Once Cleric + Valen ARE defeated, late exits (Room 3 & 4) unlock cleanly, and cleared room stays peaceful!
  g.p.cleric = true; g.p.valen = true
  g.enterRoom(4)
  assert.equal(g.enemies.length, 0, 'Previously cleared room stays peaceful on re-entry')
  Object.assign(h, { x: EXIT_X, y: 232, offset: 0, vy: 0 })
  tick(1, 'use')
  assert.equal(g.room, -1, 'Observatory exit unlocks once Cleric & Valen are defeated')
  assert.equal(travelSnapshots.at(-1).x, 3660)
  assert.ok(Math.abs(h.x - 3660) < 12 && h.y === 232)
}

// 8. Save/reload persistence + Death/Respawn inside rooms with ZERO stranded echoes
{
  const { g, h, tick, saves } = makeGame()
  g.p.echoes = 1500
  // Enter from Central Alley (489, 232) -> traverse all the way to Room 3 BEFORE killing bosses!
  Object.assign(h, { x: 489, y: 232, offset: 0 })
  tick(1, 'use')
  assert.equal(g.room, 0)
  // Mark 0, 1, 2 cleared to walk through interconnected doors into Room 3
  g.p.districts.cleared[0] = true
  g.p.districts.cleared[1] = true
  g.p.districts.cleared[2] = true
  g.enterRoom(3)
  assert.equal(g.room, 3)

  // Die inside Room 3 with 1500 echoes while Cleric & Valen are still alive!
  h.ifr = 0; h.stepIfr = 0
  g.hurt(999, -1)
  assert.equal(h.act, 'dead')
  assert.equal(g.p.echoes, 0)
  assert.ok(g.p.stain, 'Bloodstain created on death inside room')
  assert.equal(g.p.stain.amount, 1500)
  assert.equal(g.p.stain.x, 489, 'Echoes drop at accessible entry door (489), NOT stranded at 3460 behind bosses!')
  assert.equal(g.p.stain.y, 232)

  // Quick-retry respawns hunter cleanly in normal campaign
  for (let i = 0; i < 55; i++) g.tick({ x: 0, y: 0, action: null })
  g.tick({ x: 0, y: 0, action: null, retry: true })
  assert.equal(g.room, -1, 'Respawn returns cleanly to campaign')
  assert.equal(g.roomPlatforms.length, 0)
  assert.equal(g.roomObjects.length, 0)
  assert.equal(g.waterDepth, 0)

  // Simulate main.js save + reload roundtrip (only preserving {amount, x, y} on stain + sanitizeDistricts!)
  const rawSaved = JSON.parse(JSON.stringify(saves.at(-1)))
  const reloaded = blank()
  reloaded.stain = { amount: rawSaved.stain.amount, x: rawSaved.stain.x, y: rawSaved.stain.y }
  reloaded.districts = sanitizeDistricts(rawSaved.districts)
  const g2 = new Hunt(reloaded)
  assert.equal(g2.room, -1)
  assert.deepEqual(g2.p.districts.cleared, [true, true, true, false, false])

  // Recover full 1500 echoes right outside Drowned Basilica in Central Alley!
  Object.assign(g2.h, { x: 489, y: 232, offset: 0, vy: 0 })
  assert.equal(g2.interactable()?.id, 'stain', 'Bloodstain takes priority over door so echoes are recovered cleanly')
  g2.tick({ x: 0, y: 0, action: 'use' })
  assert.equal(g2.p.echoes, 1500, 'Full 1500 echoes recovered after save/reload with zero stranding')
  assert.equal(g2.p.stain, null)

  // Also test dying inside Room 3 when entered directly from 3460 AFTER beating Cleric & Valen
  const late = makeGame({ ...blank(), cleric: true, valen: true, echoes: 900 })
  Object.assign(late.h, { x: 3460, y: 232, offset: 0 })
  late.tick(1, 'use')
  assert.equal(late.g.room, 3)
  late.h.ifr = 0; late.h.stepIfr = 0
  late.g.hurt(999, -1)
  assert.equal(late.g.p.stain.x, 3460, 'Late-game direct entry drops echoes at 3460 outside Garden of Martyrs')
  assert.equal(late.g.p.stain.y, 232)
}

console.log('All district interior tests passed (5 rooms, water cycle, bone maze, breakable walls, gears/blades, flowers, hidden merchant, star alignment, relics, boss-skip gating, persistence, respawn & echoes).')
