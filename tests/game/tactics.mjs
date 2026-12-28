import assert from 'node:assert/strict'
import { Hunt, blank, stats, bossRank, weaponStance } from '../../src/game/hunt.js'
import { pilot } from '../../src/game/pilot.js'
import { tactics, paths, learn, cost } from '../../src/game/tactics.js'

const origHuntProtoKeys = Object.getOwnPropertyNames(Hunt.prototype).sort()

function createHarness(progress = blank()) {
  const events = []
  const saves = []
  const g = new Hunt(
    progress,
    e => events.push(e),
    p => saves.push(structuredClone(p))
  )
  const step = (n = 1, action = null, x = 0, y = 0, holdHeavy = false) => {
    for (let i = 0; i < n; i++) {
      tactics(g)
      g.tick({ x, y, action: i === 0 ? action : null, holdHeavy })
    }
  }
  const until = (pred, maxTicks = 400) => {
    while (!pred() && maxTicks-- > 0) step(1)
    assert.ok(pred(), 'condition did not settle within tick limit')
  }
  return { g, h: g.h, step, until, events, saves }
}

function makeDummy(g, x, y = 232, hp = 600) {
  const e = g.enemies.find(m => m.type === 'torch' && !m.variant) || g.enemies[0]
  g.enemies = [e]
  g.graves = []
  g.urns = []
  g.props = []
  Object.assign(e, {
    x,
    home: x,
    y,
    offset: 0,
    hp,
    max: hp,
    speed: 0,
    delay: 9999,
    awake: false,
    act: 'idle',
    age: 0,
    span: 0,
    poise: 0,
    poiseMax: 999,
    bleed: 0,
    bleedMax: 999,
    d: -1,
    vx: 0
  })
  return e
}

// 1. API Contract, Lazy Init, Mutual Exclusivity, Rank Cap & Zero Prototype Patching
{
  assert.equal(Array.isArray(paths), true, 'paths is an array')
  assert.equal(paths.length, 5, 'paths has 5 weapon entries')
  for (let w = 0; w < 5; w++) {
    assert.equal(Array.isArray(paths[w]), true, `paths[${w}] is an array`)
    assert.equal(paths[w].length, 2, `paths[${w}] has 2 branches`)
    for (let b = 0; b < 2; b++) {
      assert.equal(typeof paths[w][b].name, 'string')
      assert.ok(paths[w][b].name.length > 0)
      assert.equal(typeof paths[w][b].desc, 'string')
      assert.ok(paths[w][b].desc.length > 0)
    }
  }

  const { g, saves } = createHarness()
  assert.equal(g.p.training, undefined, 'blank() starts without training field')
  const c1 = cost(g, 0, 0)
  assert.ok(Number.isInteger(c1) && c1 > 0, 'cost returns positive echo cost for rank 1')
  assert.deepEqual(
    g.p.training,
    [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0]
    ],
    'cost lazily initializes g.p.training'
  )

  // Invalid indices return null / false
  assert.equal(cost(g, -1, 0), null)
  assert.equal(cost(g, 5, 0), null)
  assert.equal(cost(g, 0, 2), null)
  assert.equal(cost(g, 0.5, 0), null)
  assert.equal(learn(g, 5, 0), false)
  assert.equal(learn(g, 0, -1), false)

  // Insufficient echoes refuses learn cleanly
  g.p.echoes = c1 - 1
  assert.equal(learn(g, 0, 0), false, 'learn fails without enough echoes')
  assert.equal(g.p.echoes, c1 - 1)
  assert.equal(g.p.training[0][0], 0)

  // Learn Rank 1 -> blocks sibling branch -> scales Rank 2 cost -> maxes out
  g.p.echoes = 5000
  const savesBefore = saves.length
  assert.equal(learn(g, 0, 0), true, 'learn succeeds for rank 1')
  assert.equal(g.p.training[0][0], 1)
  assert.equal(g.p.echoes, 5000 - c1)
  assert.ok(saves.length > savesBefore, 'learn persists via g.save()')
  assert.equal(cost(g, 0, 1), null, 'learning branch 0 blocks branch 1 (cost === null)')
  assert.equal(learn(g, 0, 1), false, 'learning branch 0 blocks branch 1 (learn === false)')

  const c2 = cost(g, 0, 0)
  assert.ok(Number.isInteger(c2) && c2 > c1, 'rank 2 costs more than rank 1')
  assert.equal(learn(g, 0, 0), true, 'learn succeeds for rank 2')
  assert.equal(g.p.training[0][0], 2)
  assert.equal(cost(g, 0, 0), null, 'maxed branch returns null cost')
  assert.equal(learn(g, 0, 0), false, 'cannot learn past rank 2')

  // Malformed/conflicting saved training sanitizes cleanly via tactics()
  const corrupted = blank()
  corrupted.training = [
    [2, 1],
    [99, -5],
    null
  ]
  const gBad = new Hunt(corrupted)
  tactics(gBad)
  assert.deepEqual(gBad.p.training[0], [2, 0], 'conflicting dual-branch training resolves to exclusive branch')
  assert.deepEqual(gBad.p.training[1], [2, 0], 'out-of-range ranks clamp safely')
  assert.deepEqual(gBad.p.training[2], [0, 0], 'missing rows backfill cleanly')
  assert.equal(gBad.p.training.length, 5)
}

// 2. Weapon 0 (Saw Cleaver): Serrated Frenzy vs Long Cleave (benefits, tradeoffs & rank scaling)
{
  const measureCleaver = (branch, rank, ext) => {
    const { g, h, step, until } = createHarness()
    if (rank > 0) {
      g.p.echoes = 5000
      for (let i = 0; i < rank; i++) assert.equal(learn(g, 0, branch), true)
    }
    const e = makeDummy(g, 434)
    h.x = 400
    h.d = 1
    h.wpn = 0
    h.ext = ext
    h.sp = 96
    step(1, 'light')
    step(1) // tactics applies skill mods at swing start
    const snap = {
      bleed: h.attack.bleed,
      poise: h.attack.poise,
      power: h.attack.power,
      rallyMult: h.attack.rallyMult,
      span: h.span,
      spAfter: h.sp
    }
    until(() => h.act === 'idle')
    return { ...snap, dmgDealt: e.max - e.hp, enemyBleed: e.bleed }
  }

  const baseFold = measureCleaver(0, 0, false)
  const sf1 = measureCleaver(0, 1, false)
  const sf2 = measureCleaver(0, 2, false)
  assert.ok(sf2.bleed > sf1.bleed && sf1.bleed > baseFold.bleed, 'Serrated Frenzy scales folded bleed')
  assert.ok(sf2.span < sf1.span && sf1.span < baseFold.span, 'Serrated Frenzy speeds light recovery')
  assert.ok(sf2.rallyMult > sf1.rallyMult && sf1.rallyMult > baseFold.rallyMult, 'Serrated Frenzy boosts rally')
  assert.ok(sf2.poise < sf1.poise && sf1.poise < baseFold.poise, 'Serrated Frenzy tradeoff lowers poise')
  assert.ok(sf2.spAfter < sf1.spAfter && sf1.spAfter < baseFold.spAfter, 'Serrated Frenzy tradeoff costs extra stamina')

  const baseExt = measureCleaver(0, 0, true)
  const sf2Ext = measureCleaver(0, 2, true)
  assert.equal(baseExt.enemyBleed, 0)
  assert.ok(sf2Ext.enemyBleed >= 20, 'Serrated Frenzy adds serrated bleed even to extended Cleaver')

  const lc1Fold = measureCleaver(1, 1, false)
  const lc2Fold = measureCleaver(1, 2, false)
  const lc1Ext = measureCleaver(1, 1, true)
  const lc2Ext = measureCleaver(1, 2, true)
  assert.ok(lc2Ext.dmgDealt > lc1Ext.dmgDealt && lc1Ext.dmgDealt > baseExt.dmgDealt, 'Long Cleave scales extended power')
  assert.ok(lc2Ext.poise > lc1Ext.poise && lc1Ext.poise > baseExt.poise, 'Long Cleave boosts posture damage')
  assert.ok(lc1Fold.bleed < baseFold.bleed && lc2Fold.bleed === 0, 'Long Cleave tradeoff cuts/zeroes bleed')
  assert.ok(lc2Fold.span > lc1Fold.span && lc1Fold.span > baseFold.span, 'Long Cleave tradeoff slows folded recovery')

  // Long Cleave morph stamina refund & R2 shieldBreak
  const { g, h, step, until } = createHarness()
  g.p.echoes = 5000
  learn(g, 0, 1)
  learn(g, 0, 1)
  const e = makeDummy(g, 434)
  h.x = 400
  h.d = 1
  h.wpn = 0
  h.ext = false
  h.sp = 96
  step(1, 'light')
  step(5)
  step(1, 'morph')
  step(1)
  assert.equal(h.attack.morph, true)
  assert.equal(h.attack.shieldBreak, true, 'Long Cleave R2 morph gains shieldBreak')
  assert.ok(e.hp <= e.max)
}

// 3. Weapon 1 (Greatblade): Silver Fencer vs Reliquary Bastion
{
  // Silver Fencer: boosts thrust power, visceral damage, 1H step stamina; weakens 2H Reliquary
  const runSilver = (rank, ext) => {
    const { g, h, step, until } = createHarness()
    g.p.echoes = 5000
    for (let i = 0; i < rank; i++) learn(g, 1, 0)
    const e = makeDummy(g, 436, 232, 800)
    h.x = 400
    h.d = 1
    h.wpn = 1
    h.ext = ext
    h.sp = 96
    step(1, 'heavy')
    step(1)
    const poise = h.attack.poise
    until(() => h.act === 'idle')
    return { dmg: e.max - e.hp, poise }
  }
  const sBase1H = runSilver(0, false)
  const sR1_1H = runSilver(1, false)
  const sR2_1H = runSilver(2, false)
  assert.ok(sR2_1H.dmg > sR1_1H.dmg && sR1_1H.dmg > sBase1H.dmg, 'Silver Fencer scales 1H thrust heavy power')

  const sBase2H = runSilver(0, true)
  const sR2_2H = runSilver(2, true)
  assert.ok(sR2_2H.dmg < sBase2H.dmg && sR2_2H.poise < sBase2H.poise, 'Silver Fencer tradeoff weakens 2H Reliquary')

  // Silver Fencer visceral bonus damage
  const runVisceral = (wpn, branch, rank) => {
    const { g, h, step, until } = createHarness()
    g.p.echoes = 5000
    for (let i = 0; i < rank; i++) learn(g, wpn, branch)
    const e = makeDummy(g, 424, 232, 900)
    g.act(e, 'kneel', 120)
    h.x = 400
    h.d = 1
    h.wpn = wpn
    h.ext = false
    step(1, 'light')
    assert.equal(h.act, 'execute')
    until(() => h.act === 'idle', 120)
    return e.max - e.hp
  }
  const vBase = runVisceral(1, 0, 0)
  const vSF1 = runVisceral(1, 0, 1)
  const vSF2 = runVisceral(1, 0, 2)
  assert.ok(vSF2 > vSF1 && vSF1 > vBase, `Silver Fencer scales visceral damage (${vBase} < ${vSF1} < ${vSF2})`)

  // Reliquary Bastion: 2H lights gain armor, waves boosted, R2 charged spawns rear wave, guard restores SP; dodge tradeoff
  const { g, h, step, until } = createHarness()
  g.p.echoes = 5000
  learn(g, 1, 1)
  learn(g, 1, 1)
  makeDummy(g, 520, 232, 800)
  h.x = 400
  h.d = 1
  h.wpn = 1
  h.ext = true
  h.sp = 96
  step(1, 'light')
  step(1)
  assert.equal(h.attack.playerArmor, true, 'Reliquary Bastion grants hyper-armor to 2H lights')
  until(() => h.act === 'idle')

  // Dodge tradeoff on Reliquary Bastion
  h.sp = 96
  const baseStepIfr = weaponStance(1, true).stepIfr
  step(1, 'step', 1)
  step(1)
  assert.ok(h.stepIfr < baseStepIfr, 'Reliquary Bastion tradeoff reduces quickstep i-frames')
  until(() => h.act === 'idle')

  // Charged heavy R2 emits both forward and rear shockwaves!
  h.x = 400
  h.d = 1
  h.sp = 96
  step(1, 'heavy', 0, 0, true)
  for (let i = 0; i < 26; i++) step(1, null, 0, 0, true)
  step(1, null, 0, 0, false)
  assert.equal(h.attack.charged, true)
  until(() => g.waves.filter(w => w.playerWave).length >= 2, 40)
  const dirs = new Set(g.waves.filter(w => w.playerWave).map(w => w.dir))
  assert.ok(dirs.has(1) && dirs.has(-1), 'Reliquary Bastion R2 charged heavy radiates twin forward + rear waves')
}

// 4. Weapon 2 (Chain Flail): Scourge Lash vs Iron Censer
{
  // Scourge Lash: uncoiled whip power, bleed & stamina refund on hit; lowers posture & lengthens recovery
  const testFlail = (branch, rank) => {
    const { g, h, step, until } = createHarness()
    g.p.echoes = 5000
    for (let i = 0; i < rank; i++) learn(g, 2, branch)
    const e = makeDummy(g, 456, 232, 700)
    h.x = 400
    h.d = 1
    h.wpn = 2
    h.ext = true
    h.sp = 96
    step(1, 'light')
    step(1)
    const init = { sp: h.sp, poise: h.attack.poise, bleed: h.attack.bleed, span: h.span }
    let maxSpDuringSwing = h.sp
    while (h.act === 'swing') {
      step(1)
      if (h.sp > maxSpDuringSwing) maxSpDuringSwing = h.sp
    }
    return { ...init, dmg: e.max - e.hp, maxSpDuringSwing }
  }

  const fBase = testFlail(0, 0)
  const fSL2 = testFlail(0, 2)
  assert.ok(fSL2.dmg > fBase.dmg && fSL2.bleed > fBase.bleed, 'Scourge Lash boosts uncoiled whip power & bleed')
  assert.ok(fSL2.maxSpDuringSwing > fSL2.sp, 'Scourge Lash refunds stamina on uncoiled contact')
  assert.ok(fSL2.poise < fBase.poise && fSL2.span > fBase.span, 'Scourge Lash tradeoff lowers poise & lengthens recovery')

  // Iron Censer: light swing shatters Knight frontal shield, zero bleed at R2, faster charge still chimes chargeReady
  const { g, h, step, until, events } = createHarness()
  g.p.echoes = 5000
  learn(g, 2, 1)
  learn(g, 2, 1)
  const knight = g.enemies.find(e => e.variant === 'knight' && !e.miniboss)
  g.enemies = [knight]
  Object.assign(knight, { x: 438, home: 438, y: 232, d: -1, hp: 200, max: 200, speed: 0, delay: 999, awake: true, shieldBreak: 0 })
  h.x = 400
  h.d = 1
  h.wpn = 2
  h.ext = false
  h.sp = 96
  step(1, 'light')
  step(1)
  assert.equal(h.attack.bleed, 0, 'Iron Censer R2 tradeoff zeroes bleed')
  assert.equal(h.attack.shieldBreak, true)
  until(() => h.act === 'idle')
  assert.ok(knight.hp < 200 && knight.shieldBreak > 0, 'Iron Censer light swing breaks Knight frontal shield')

  // Faster heavyCharge chimes chargeReady in fewer ticks than baseline 24
  h.sp = 96
  step(1, 'heavy', 0, 0, true)
  let ticks = 0
  while (!events.some(e => e.type === 'chargeReady') && ticks < 22) {
    step(1, null, 0, 0, true)
    ticks++
  }
  assert.ok(events.some(e => e.type === 'chargeReady') && ticks < 20, `Iron Censer R2 charges faster (${ticks} ticks)`)
}

// 5. Weapon 3 (Church Hammer): Cathedral Anvil vs Bellbreaker Mace
{
  const testHammer = (branch, rank, ext, action) => {
    const { g, h, step, until } = createHarness()
    g.p.echoes = 5000
    for (let i = 0; i < rank; i++) learn(g, 3, branch)
    const e = makeDummy(g, 440, 232, 800)
    h.x = 400
    h.d = 1
    h.wpn = 3
    h.ext = ext
    h.sp = 96
    step(1, action)
    step(1)
    const snap = { wind: h.attack.wind, span: h.span, sp: h.sp, poise: h.attack.poise, armor: h.attack.playerArmor, rallyMult: h.attack.rallyMult }
    until(() => h.act === 'idle')
    return { ...snap, dmg: e.max - e.hp }
  }

  const hBaseLight = testHammer(0, 0, false, 'light')
  const hAnvilLight = testHammer(0, 2, false, 'light')
  const hBaseKirkHeavy = testHammer(0, 0, true, 'heavy')
  const hAnvilKirkHeavy = testHammer(0, 2, true, 'heavy')
  const hAnvilKirkLight = testHammer(0, 1, true, 'light')
  assert.ok(hAnvilKirkHeavy.dmg > hBaseKirkHeavy.dmg, 'Cathedral Anvil boosts heavy Kirk damage')
  assert.equal(hAnvilKirkLight.armor, true, 'Cathedral Anvil grants 2H light armor')
  assert.ok(hAnvilLight.wind > hBaseLight.wind, 'Cathedral Anvil tradeoff slows light windup')

  const hMace1H = testHammer(1, 2, false, 'light')
  const hMaceKirk = testHammer(1, 2, true, 'heavy')
  assert.ok(hMace1H.sp > hBaseLight.sp && hMace1H.span < hBaseLight.span, 'Bellbreaker Mace speeds & refunds 1H mace')
  assert.ok(hMace1H.poise > hBaseLight.poise && hMace1H.rallyMult > hBaseLight.rallyMult, 'Bellbreaker Mace boosts 1H rally & posture')
  assert.ok(hMaceKirk.dmg < hBaseKirkHeavy.dmg, 'Bellbreaker Mace tradeoff weakens 2H Kirk')
}

// 6. Weapon 4 (Twin Blades): Arterial Waltz vs Mercy Executioner
{
  const testTwins = (branch, rank, ext) => {
    const { g, h, step, until } = createHarness()
    g.p.echoes = 5000
    for (let i = 0; i < rank; i++) learn(g, 4, branch)
    const e = makeDummy(g, 426, 232, 700)
    h.x = 400
    h.d = 1
    h.wpn = 4
    h.ext = ext
    h.sp = 96
    step(1, 'light')
    step(1)
    const snap = { bleed: h.attack.bleed, poise: h.attack.poise, rallyMult: h.attack.rallyMult, sp0: h.sp }
    let maxSp = h.sp
    while (h.act === 'swing') {
      step(1)
      if (h.sp > maxSp) maxSp = h.sp
    }
    return { ...snap, dmg: e.max - e.hp, maxSp }
  }

  const tBaseSplit = testTwins(0, 0, true)
  const tWaltzSplit = testTwins(0, 2, true)
  assert.ok(tWaltzSplit.bleed > tBaseSplit.bleed, 'Arterial Waltz boosts bleed')
  assert.ok(tWaltzSplit.maxSp > tWaltzSplit.sp0, 'Arterial Waltz refunds stamina on split flurry hits')
  assert.ok(tWaltzSplit.dmg < tBaseSplit.dmg && tWaltzSplit.poise < tBaseSplit.poise, 'Arterial Waltz tradeoff lowers raw power & posture')

  // Arterial Waltz adds dodge i-frames
  const { g: gW, h: hW, step: sW } = createHarness()
  gW.p.echoes = 5000
  learn(gW, 4, 0)
  learn(gW, 4, 0)
  gW.enemies = []
  hW.wpn = 4
  hW.ext = true
  hW.sp = 96
  sW(1, 'step', 1)
  sW(1)
  assert.ok(hW.stepIfr > weaponStance(4, true).stepIfr, 'Arterial Waltz increases quickstep i-frames')

  // Mercy Executioner boosts linked damage & visceral, reduces bleed & rally
  const tBaseLinked = testTwins(1, 0, false)
  const tMercyLinked = testTwins(1, 2, false)
  assert.ok(tMercyLinked.dmg > tBaseLinked.dmg, 'Mercy Executioner boosts linked 1H damage')
  assert.ok(tMercyLinked.bleed < tBaseLinked.bleed && tMercyLinked.rallyMult < tBaseLinked.rallyMult, 'Mercy Executioner tradeoff cuts bleed & rally')

  const execDmg = rank => {
    const { g, h, step, until } = createHarness()
    g.p.echoes = 5000
    for (let i = 0; i < rank; i++) learn(g, 4, 1)
    const e = makeDummy(g, 424, 232, 900)
    g.act(e, 'kneel', 120)
    h.x = 400
    h.d = 1
    h.wpn = 4
    step(1, 'light')
    until(() => h.act === 'idle', 120)
    return e.max - e.hp
  }
  assert.ok(execDmg(2) > execDmg(1) && execDmg(1) > execDmg(0), 'Mercy Executioner scales visceral damage')
}

// 7. Pre-Tell Feint, Strict Telegraph Lockout & Zero Input Reading
{
  // 7a. Valen P1 performs a pre-tell feint STRICTLY BEFORE glint, never double-feints, and follows with honest telegraphed attack
  const { g, h, step, events } = createHarness()
  const valen = g.enemies.find(e => e.type === 'valen')
  g.enemies = [valen]
  g.graves = []
  Object.assign(valen, { x: 3200, y: 232, awake: true, phase: 1, ext: true, sequence: 3, delay: 99, d: -1 })
  h.x = 3145
  h.y = 232
  h.ifr = 999
  g.act(valen, 'swing', 66, { kind: 'spin', wind: 36, span: 66, reach: 76, parryable: true, armor: true, low: false, dmg: 24, reverse: true, hit: false })
  valen.age = 7 // strictly before glint (wind - 16 = 20)
  assert.equal(g.parry(valen), false)
  const glintsBefore = events.filter(e => e.type === 'glint').length
  step(1)
  assert.equal(valen.act, 'step', 'Valen P1 cancels early windup into a pre-tell feint step')
  assert.equal(events.filter(e => e.type === 'glint').length, glintsBefore, 'Feint occurs strictly before any glint tell')

  // Let Valen finish feint step and commit follow-up -> MUST NOT double-feint and MUST emit real glint/tell
  let sawRealTell = false
  for (let i = 0; i < 65; i++) {
    step(1)
    if (g.parry(valen) || g.unparryableWarn(valen) || events.some(e => e.type === 'glint' || e.type === 'aim')) {
      sawRealTell = true
      break
    }
  }
  assert.equal(sawRealTell, true, 'After a feint, Valen commits to a real, honestly telegraphed attack')

  // 7b. Strict Telegraph Lockout: once inside tell window (age >= wind - 16), tactics NEVER cancels or mutates attack!
  const { g: gLock, h: hLock, step: sLock } = createHarness()
  const vLock = gLock.enemies.find(e => e.type === 'valen')
  gLock.enemies = [vLock]
  gLock.graves = []
  Object.assign(vLock, { x: 3200, y: 232, awake: true, phase: 1, ext: true, sequence: 3, delay: 0, d: -1 })
  hLock.x = 3145
  hLock.ifr = 999
  const atk = { kind: 'spin', wind: 36, span: 66, reach: 76, parryable: true, armor: true, low: false, dmg: 24, reverse: true, hit: false }
  gLock.act(vLock, 'swing', 66, atk)
  vLock.age = 20 // inside tell window (wind - 16)
  assert.equal(gLock.parry(vLock), true)
  tactics(gLock)
  assert.equal(vLock.act, 'swing', 'tactics NEVER cancels an attack after tell begins')
  assert.equal(vLock.attack, atk, 'tactics NEVER replaces an attack object after tell begins')
  assert.equal(vLock.attack.wind, 36, 'tactics NEVER alters attack windup after tell begins')
  assert.equal(vLock.attack.parryable, true, 'tactics NEVER flips parryable flag after tell begins')
  sLock(1)

  // 7c. Zero Input Reading: g.pending or frame-0 player input produces ZERO immediate enemy override
  const { g: gNoRead, h: hNoRead } = createHarness()
  const saw = gNoRead.enemies.find(e => e.type === 'saw' && !e.variant)
  gNoRead.enemies = [saw]
  Object.assign(saw, { x: 560, home: 560, y: 232, awake: true, act: 'idle', delay: 25, d: -1 })
  hNoRead.x = 500
  hNoRead.hp = 40
  gNoRead.pending = { name: 'heal', life: 8 }
  tactics(gNoRead)
  assert.equal(saw.act, 'idle', 'g.pending heal does NOT trigger enemy input-reading interruption')
  assert.equal(saw.delay, 25, 'g.pending heal does NOT shorten enemy attack delay')
}

// 8. Retreat on Wound (Normal, Corner-Aware Boss & Perched Rifleman Safety)
{
  // 8a. Wounded Saw retreats via step after hurt recovery
  const { g, h, step, until } = createHarness()
  const saw = g.enemies.find(e => e.type === 'saw' && !e.variant)
  g.enemies = [saw]
  Object.assign(saw, { x: 580, home: 580, y: 232, awake: true, delay: 40, d: -1 })
  h.x = 540
  h.ifr = 999
  step(1) // baseline prevHp
  g.hit(saw, 28, 4, 50, 'melee') // staggers into hurt and wounds > 25% HP
  assert.equal(saw.act, 'hurt')
  let steppedBack = false
  for (let i = 0; i < 30; i++) {
    step(1)
    if (saw.act === 'step' && saw.attack?.stepDir === 1) {
      steppedBack = true
      break
    }
  }
  assert.equal(steppedBack, true, 'Wounded Butcher retreats away from hunter upon recovering from hurt')

  // 8b. Perched Rifleman NEVER steps off its stone perch when wounded
  const { g: gR, h: hR, step: sR } = createHarness()
  const rifle = gR.enemies.find(e => e.type === 'rifle')
  const homeX = rifle.home
  gR.enemies = [rifle]
  rifle.awake = true
  hR.x = rifle.x - 40
  hR.offset = 32
  sR(1)
  gR.hit(rifle, 30, 4, 40, 'melee')
  for (let i = 0; i < 25; i++) {
    sR(1)
    assert.notEqual(rifle.act, 'step', 'Perched Rifleman never retreats off perch via step')
    assert.ok(Math.abs(rifle.x - homeX) <= 16, 'Perched Rifleman remains strictly on perch')
  }

  // 8c. Cornered Malakor escapes TOWARD arena center instead of backing into the wall
  const { g: gM, h: hM, step: sM } = createHarness()
  const mal = gM.enemies.find(e => e.type === 'malakor')
  gM.enemies = [mal]
  Object.assign(mal, { x: 4378, y: 232, awake: true, delay: 40, d: -1 }) // pinned near right wall (4390)
  hM.x = 4325
  hM.ifr = 999
  sM(1)
  gM.hit(mal, 120, 0, 0, 'melee') // > 8% max HP wound while cornered
  sM(1)
  assert.equal(mal.act, 'step', 'Wounded Malakor glides away')
  assert.equal(mal.attack?.stepDir, -1, 'Cornered Malakor glides toward arena center (-1) instead of into right wall')
  // 8d. Optional interior roomBounds & onPlatform enemies respect room bounds during retreat/spacing
  const { g: gI, h: hI, step: sI } = createHarness()
  const roomMob = gI.makeEnemy('saw', 220, 232, false, null, { onPlatform: true, roomBounds: [195, 245] })
  gI.enemies = [roomMob]
  gI.room = 0
  roomMob.awake = true
  roomMob.delay = 40
  hI.x = 185
  hI.y = 232
  hI.ifr = 999
  sI(1)
  gI.hit(roomMob, 30, 0, 0, 'melee')
  for (let i = 0; i < 12; i++) {
    sI(1)
    assert.ok(roomMob.x >= 195 && roomMob.x <= 245, `Interior platform enemy stays inside roomBounds (${roomMob.x})`)
  }
}

// 9. Squad Coordination: Vanguard / Flanker / Support Roles, Shield Screen & Baton Handoff
{
  // 9a. Knight (Vanguard) + Saw (Flanker): Saw holds delay & spacing while Knight swings, then releases on recovery!
  const { g, h, step, until } = createHarness()
  const knight = g.enemies.find(e => e.variant === 'knight' && !e.miniboss)
  const saw = g.enemies.find(e => e.type === 'saw' && !e.variant)
  g.enemies = [knight, saw]
  Object.assign(knight, { x: 1945, home: 1945, y: 232, awake: true, d: -1, delay: 0, shieldBreak: 0 })
  Object.assign(saw, { x: 1962, home: 1980, y: 232, awake: true, d: -1, delay: 0 })
  h.x = 1900
  h.y = 232
  h.ifr = 999
  g.act(knight, 'swing', 70, { kind: 'charge', wind: 38, span: 70, reach: 64, parryable: true, armor: true, low: true, dmg: 22, hit: false })
  knight.age = 15
  const sawStartX = saw.x
  tactics(g)
  assert.ok(saw.delay >= 12, 'Flanker holds attack turn while Vanguard commits to swing')
  assert.ok(saw.x > sawStartX, 'Flanker widens formation spacing behind Vanguard instead of overlapping')

  // Baton handoff: once Knight enters late recovery, Flanker's hold drops to strike cleanly
  knight.age = 50 // wind (38) + 12 -> late recovery
  saw.delay = 20
  tactics(g)
  assert.ok(saw.delay <= 6, 'Flanker receives baton handoff when Vanguard enters late recovery')

  // 9b. Cantor (Support) stays behind Torch escort and prioritizes chant when ally is wounded
  const { g: gC, h: hC } = createHarness()
  const cantor = gC.enemies.find(e => e.variant === 'cantor')
  const escort = gC.enemies.find(e => e.type === 'torch' && !e.variant)
  gC.enemies = [cantor, escort]
  Object.assign(escort, { x: 900, home: 900, y: 232, awake: true, d: -1, hp: 30, max: 74, delay: 30 })
  Object.assign(cantor, { x: 925, home: 925, y: 232, awake: true, d: -1, chantCd: 0, delay: 25 })
  hC.x = 855
  hC.y = 232
  const cantorStartX = cantor.x
  tactics(gC)
  assert.ok(cantor.x > cantorStartX, 'Cantor maintains backline spacing behind melee escort')
  assert.ok(cantor.delay <= 4, 'Cantor prioritizes healing/buffing chant when escort is wounded')

  // 9c. Shielded Knight counters cleanly after blocking a frontal light attack
  const { g: gK, h: hK, step: sK } = createHarness()
  const kn = gK.enemies.find(e => e.variant === 'knight' && !e.miniboss)
  gK.enemies = [kn]
  Object.assign(kn, { x: 1945, home: 1945, y: 232, awake: true, d: -1, speed: 0, delay: 35, shieldBreak: 0 })
  hK.x = 1912
  hK.y = 232
  hK.d = 1
  hK.wpn = 0
  hK.ext = false
  sK(1, 'light')
  // Wait for hit to clang off shield (flash === 2) and freeze to clear
  for (let i = 0; i < 16; i++) {
    sK(1)
    if (kn.delay <= 6) break
  }
  assert.ok(kn.delay <= 6, 'Knight primes a disciplined counter-riposte after blocking frontal strike')
}

// 10. Unique Boss Patterns (Cleric, Valen P1/P2, Malakor)
{
  // 10a. Cleric adapts to close pressure with backhand, and adapts to limb-break with bridge spacing
  const { g, h, step, until } = createHarness()
  const cleric = g.enemies.find(e => e.type === 'cleric')
  g.enemies = [cleric]
  Object.assign(cleric, { x: 2300, y: 232, awake: true, delay: 120, d: -1 })
  h.x = 2255
  h.y = 232
  h.ifr = 999
  // Build past close-pressure habit via 2 completed swings
  for (let sw = 0; sw < 2; sw++) {
    h.sp = 96
    step(1, 'light')
    until(() => h.act === 'idle')
    cleric.hp = cleric.max
    cleric.poise = 0
    cleric.limb = 0
    g.act(cleric, 'idle', 0)
    cleric.delay = 120
  }
  cleric.delay = 1
  cleric.x = 2300
  h.x = 2255
  tactics(g)
  assert.equal(cleric.act, 'swing')
  assert.equal(cleric.attack.kind, 'backhand', 'Cleric adapts to repeated close crowding with territorial backhand')

  // Limb-break adaptation
  g.act(cleric, 'idle', 0)
  cleric.x = 2300
  cleric.limbsBroken = 1
  cleric.delay = 1
  const cPreX = cleric.x
  tactics(g)
  tactics(g)
  assert.ok(cleric.x > cPreX, 'Cleric backs off briefly to protect broken limb after recovering from kneel')

  // 10b. Valen P1 shifts to 2H under close pressure and to 1H blunderbuss against ranged kiting
  const { g: gV, h: hV, step: sV } = createHarness()
  const valen = gV.enemies.find(e => e.type === 'valen')
  gV.enemies = [valen]
  gV.graves = []
  Object.assign(valen, { x: 3200, y: 232, awake: true, phase: 1, ext: true, delay: 120, d: -1 })
  hV.x = 3060
  hV.y = 232
  hV.ifr = 999
  // Build past ranged habit via 2 pistol shots from range
  for (let sh = 0; sh < 2; sh++) {
    sV(1, 'gun')
    sV(22)
    valen.hp = valen.max
    gV.act(valen, 'idle', 0)
    valen.delay = 120
  }
  valen.delay = 1
  tactics(gV)
  assert.equal(valen.ext, false, 'Valen P1 shifts back to 1H against ranged kiting')
  assert.equal(valen.attack?.kind, 'shot', 'Valen P1 counters ranged kiting with blunderbuss fire')

  // 10c. Malakor adapts to sustained crouching with P2 low surge, and glides back after casting pillars
  const { g: gM, h: hM, step: sM } = createHarness()
  const mal = gM.enemies.find(e => e.type === 'malakor')
  gM.enemies = [mal]
  Object.assign(mal, { x: 4050, y: 232, awake: true, phase: 2, delay: 120, d: -1 })
  hM.x = 3975
  hM.y = 232
  hM.ifr = 999
  for (let i = 0; i < 48; i++) sM(1, null, 0, 1) // sustained crouch habit
  mal.delay = 1
  tactics(gM)
  assert.equal(mal.attack?.kind, 'surge', 'Malakor P2 adapts to sustained crouching with low twin-wave surge')

  // Post-pillar glide spacing
  gM.pillars.push({ x: 3975, y: 232, warn: 40, active: 22, dmg: 30, hit: false })
  gM.act(mal, 'swing', 68, { kind: 'pillars', wind: 36, span: 68, reach: 260, parryable: false, armor: true, low: false, dmg: 30, hit: true })
  mal.age = 67
  sM(1) // finishes pillars -> returns to idle
  sM(1) // tactics triggers post-pillar altar glide
  assert.equal(mal.act, 'step', 'Malakor glides to respect altar spacing right after summoning Crimson Pillars')
}

// Helper to verify tactics(g) NEVER mutates or cancels any attack once its tell has appeared
function attachTelegraphWatchdog(g) {
  const toldAttacks = new WeakSet()
  let preSnap = []
  let violations = 0
  return {
    beforeTactics() {
      preSnap = []
      for (const e of g.enemies) {
        if (e.hp <= 0 || e.act !== 'swing' || !e.attack) continue
        const inTell =
          g.parry(e) ||
          g.unparryableWarn(e) ||
          ((e.attack.kind === 'shot' || e.attack.kind === 'volley') && e.age >= e.attack.wind - 14) ||
          e.age >= e.attack.wind
        if (inTell) toldAttacks.add(e.attack)
        if (toldAttacks.has(e.attack)) {
          preSnap.push({
            e,
            attack: e.attack,
            wind: e.attack.wind,
            parryable: !!e.attack.parryable,
            kind: e.attack.kind,
            dmg: e.attack.dmg
          })
        }
      }
    },
    afterTactics() {
      for (const snap of preSnap) {
        const { e } = snap
        if (
          e.act !== 'swing' ||
          e.attack !== snap.attack ||
          e.attack.wind !== snap.wind ||
          !!e.attack.parryable !== snap.parryable ||
          e.attack.kind !== snap.kind ||
          e.attack.dmg !== snap.dmg
        ) {
          violations++
        }
      }
    },
    get violations() {
      return violations
    }
  }
}

// 11. Full Campaign Simulation WITH tactics(g) before g.tick(pilot(g))
{
  const events = {}
  const phases = new Set()
  const locations = new Set()
  let won = false
  const g = new Hunt(blank(), e => {
    events[e.type] = (events[e.type] || 0) + 1
    if (e.type === 'win') won = true
  })
  const watchdog = attachTelegraphWatchdog(g)
  for (let n = 0; n < 24000 && !won; n++) {
    watchdog.beforeTactics()
    tactics(g)
    watchdog.afterTactics()
    g.tick(pilot(g))
    if (g.boss) phases.add(g.boss.type + g.boss.phase)
    locations.add(g.zone)
  }
  assert.equal(watchdog.violations, 0, 'Campaign with tactics has ZERO post-tell telegraph mutations')
  assert.equal(locations.size, 5, 'Campaign with tactics visits all 5 zones')
  assert.equal(phases.size, 6, 'Campaign with tactics fights all 6 boss phases')
  assert.ok(g.p.lever && g.p.cleric && g.p.valen && g.p.malakor && won, `Campaign completable with tactics (clock=${g.clock}, deaths=${g.deaths})`)
  for (const v of ['knight', 'crawler', 'cantor', 'gargoyle', 'ambusher']) {
    assert.ok((g.p.kills[v] || 0) >= 1, `Campaign defeats ${v} variant with tactics`)
  }
  assert.equal(events.desperation, 3, 'All 3 bosses execute unique desperation moves with tactics')
  console.log(`Campaign WITH tactics: PASSED in ${g.clock} ticks, deaths=${g.deaths}, echoes=${g.p.echoes}`)
}

// 12. 3-Boss Rush Simulation WITH tactics(g) (Base AND Skill-Tuned Runs)
{
  const runRush = (setupSkills = null) => {
    const g = new Hunt(blank(0, true))
    if (setupSkills) setupSkills(g)
    const watchdog = attachTelegraphWatchdog(g)
    for (let i = 0; i < 16000 && !g.p.malakor; i++) {
      watchdog.beforeTactics()
      tactics(g)
      watchdog.afterTactics()
      g.tick(pilot(g))
    }
    return { g, violations: watchdog.violations }
  }

  const baseRush = runRush()
  assert.equal(baseRush.violations, 0, 'Boss Rush with tactics has ZERO post-tell telegraph mutations')
  assert.ok(
    baseRush.g.p.cleric && baseRush.g.p.valen && baseRush.g.p.malakor,
    `3-Boss Rush completable WITH tactics (ticks=${baseRush.g.clock}, deaths=${baseRush.g.deaths})`
  )
  assert.ok(['S+', 'S', 'A', 'B'].includes(bossRank(baseRush.g.rushStats)), 'Boss Rush rank valid with tactics')
  console.log(
    `Boss Rush (base) WITH tactics: PASSED in ${baseRush.g.clock} ticks, rank=${bossRank(baseRush.g.rushStats)}, hits=${baseRush.g.rushStats.hits}, deaths=${baseRush.g.deaths}`
  )

  // Skill-tuned Boss Rush: Saw Cleaver Serrated Frenzy R2
  const frenziedRush = runRush(g => {
    g.p.echoes = 2000
    assert.equal(learn(g, 0, 0), true)
    assert.equal(learn(g, 0, 0), true)
  })
  assert.equal(frenziedRush.violations, 0)
  assert.ok(frenziedRush.g.p.cleric && frenziedRush.g.p.valen && frenziedRush.g.p.malakor, 'Boss Rush completable with Serrated Frenzy R2')
  console.log(
    `Boss Rush (Serrated Frenzy R2) WITH tactics: PASSED in ${frenziedRush.g.clock} ticks, rank=${bossRank(frenziedRush.g.rushStats)}, hits=${frenziedRush.g.rushStats.hits}, deaths=${frenziedRush.g.deaths}`
  )
}

// 13. Verify Hunt.prototype was never patched
assert.deepEqual(
  Object.getOwnPropertyNames(Hunt.prototype).sort(),
  origHuntProtoKeys,
  'tactics.js does not patch Hunt.prototype'
)

console.log('All tactics, adaptive AI, feint/telegraph fairness, squad coordination, unique boss pattern, weapon skill tree, campaign, and Boss Rush tests passed.')
