// Adaptive enemy & boss tactics plus mutually exclusive weapon skill trees.
// Designed to run via tactics(g) BEFORE g.tick(inp) each play update with zero prototype patching.
import { stats } from './hunt.js'

const { abs, min, max, round } = Math
const bound = (v, a, b) => max(a, min(b, v))
const signTo = n => (n < 0 ? -1 : 1)

const MAX_RANK = 2
const COSTS = [450, 1100]
// Strictly earlier than glint (w-16 / w-13 P2), unparryable (w-16), and ranged aim (w-14).
const TELL_GUARD = 18

export const paths = [
  // 0: Saw Cleaver
  [
    {
      name: 'Serrated Frenzy',
      desc: '+35/70% bleed (even extended), faster recovery & rally; -18/32% posture, +2/3 swing stamina'
    },
    {
      name: 'Long Cleave',
      desc: '+18/34% extended & morph damage, +25/48% posture & morph stamina; -50/100% bleed, slower folded recovery'
    }
  ],
  // 1: Greatblade
  [
    {
      name: 'Silver Fencer',
      desc: '+16/30% thrust, dash & +20/38% visceral damage, cheaper 1H steps; -16/28% Reliquary power & posture'
    },
    {
      name: 'Reliquary Bastion',
      desc: '2H lights gain armor, +20/38% 2H & wave damage, guard restores stamina; heavier, shorter dodges'
    }
  ],
  // 2: Chain Flail
  [
    {
      name: 'Scourge Lash',
      desc: '+20/38% uncoiled whip damage, +35/65% bleed & stamina on hit; -22/38% posture, longer recovery'
    },
    {
      name: 'Iron Censer',
      desc: 'All strikes crush shields & armor, +28/52% posture & faster charge; -50/100% bleed, costlier whip'
    }
  ],
  // 3: Church Hammer
  [
    {
      name: 'Cathedral Anvil',
      desc: '+20/38% heavy, plunge & wave power, 2H light armor, faster charge; slower lights & heavier dodges'
    },
    {
      name: 'Bellbreaker Mace',
      desc: '+10/20% faster, cheaper 1H mace & steps, +25/48% rally & +22/40% posture; -18/30% 2H Kirk & waves'
    }
  ],
  // 4: Twin Blades
  [
    {
      name: 'Arterial Waltz',
      desc: '+35/70% bleed, +2/4 dodge i-frames & stamina on flurry hits; -10/18% base damage, -25/45% posture'
    },
    {
      name: 'Mercy Executioner',
      desc: '+20/38% linked & dash damage, +24/45% visceral & heavy posture; -40/75% bleed & -25/45% rally'
    }
  ]
]

function clampInt(v, lo, hi) {
  const n = Number(v)
  if (!Number.isFinite(n)) return lo
  return max(lo, min(hi, Math.trunc(n)))
}

function ensureTraining(g) {
  const p = g?.p
  if (!p || typeof p !== 'object') return null
  const raw = Array.isArray(p.training) ? p.training : null
  if (
    raw &&
    raw.length === 5 &&
    raw.every(
      row =>
        Array.isArray(row) &&
        row.length === 2 &&
        Number.isInteger(row[0]) &&
        Number.isInteger(row[1]) &&
        row[0] >= 0 &&
        row[0] <= MAX_RANK &&
        row[1] >= 0 &&
        row[1] <= MAX_RANK &&
        !(row[0] > 0 && row[1] > 0)
    )
  ) {
    return raw
  }
  p.training = Array.from({ length: 5 }, (_, w) => {
    const r0 = clampInt(raw?.[w]?.[0], 0, MAX_RANK)
    const r1 = clampInt(raw?.[w]?.[1], 0, MAX_RANK)
    if (r0 > 0 && r1 > 0) return r0 >= r1 ? [r0, 0] : [0, r1]
    return [r0, r1]
  })
  return p.training
}

export function cost(g, wpn, branch) {
  if (!Number.isInteger(wpn) || wpn < 0 || wpn >= 5) return null
  if (branch !== 0 && branch !== 1) return null
  const tr = ensureTraining(g)
  if (!tr) return null
  const rank = tr[wpn][branch]
  const other = tr[wpn][1 - branch]
  if (other > 0 || rank >= MAX_RANK) return null
  return COSTS[rank]
}

export function learn(g, wpn, branch) {
  const c = cost(g, wpn, branch)
  if (c === null) return false
  const echoes = Number(g.p.echoes) || 0
  if (echoes < c) return false
  g.p.echoes = echoes - c
  g.p.training[wpn][branch]++
  if (typeof g.save === 'function') g.save()
  if (typeof g.emit === 'function') {
    const h = g.h
    g.emit(
      'forge',
      h?.x ?? 0,
      (h?.y ?? 0) - (h?.offset ?? 0) - 24,
      g.p.training[wpn][branch],
      h?.d ?? 1,
      { wpn, branch }
    )
  }
  return true
}

// Per-Hunt and per-Enemy transient state (never pollutes save data or prototypes).
const huntState = new WeakMap()

function getHuntState(g) {
  let st = huntState.get(g)
  if (!st) {
    st = {
      hero: null,
      seenAttacks: new WeakSet(),
      seenPlunges: new WeakSet(),
      seenWaves: new WeakSet(),
      attackHits: new WeakMap(),
      enemies: new WeakMap(),
      prevAct: 'idle',
      prevAge: 0,
      prevCounterTime: 0,
      prevSp: 0,
      chargeStep: 0,
      execTarget: null,
      execPreHp: 0,
      execApplied: false,
      rearWaveFired: new WeakSet(),
      // Rolling memory of past completed/committed player habits (never reads g.pending or frame-0 inputs)
      mem: {
        closePressure: 0,
        rangedHabit: 0,
        retreatHabit: 0,
        crouchHabit: 0,
        airHabit: 0,
        parryHabit: 0,
        crouchTicks: 0,
        airTicks: 0,
        recordedSwing: null,
        recordedStepTick: -999,
        recordedRangedTick: -999
      }
    }
    huntState.set(g, st)
  }
  if (st.hero !== g.h) {
    st.hero = g.h
    st.prevAct = g.h?.act || 'idle'
    st.prevAge = g.h?.age || 0
    st.prevCounterTime = g.h?.counterTime || 0
    st.prevSp = g.h?.sp || 0
    st.chargeStep = 0
    st.execTarget = null
    st.execPreHp = 0
    st.execApplied = false
    st.mem.crouchTicks = 0
    st.mem.airTicks = 0
    st.mem.recordedSwing = null
  }
  return st
}

function getEnemyState(st, e) {
  let est = st.enemies.get(e)
  if (!est) {
    est = {
      prevHp: e.hp,
      prevAct: e.act,
      prevAttack: e.attack,
      recentDmg: 0,
      recentHits: 0,
      woundTimer: 0,
      woundedOnce: false,
      retreatCd: 0,
      feintCd: 0,
      afterFeint: false,
      feintQueuedFollowup: false,
      backoffTicks: 0,
      role: 'solo',
      limbAdapted: e.limbsBroken || 0
    }
    st.enemies.set(e, est)
  }
  return est
}

function activeSkill(training, wpn) {
  const row = training?.[wpn]
  if (!row) return { branch: -1, rank: 0 }
  if (row[0] > 0) return { branch: 0, rank: row[0] }
  if (row[1] > 0) return { branch: 1, rank: row[1] }
  return { branch: -1, rank: 0 }
}

function applyWeaponSkills(g, st, training) {
  const h = g.h
  if (!h || h.act === 'dead') return
  const s = stats(g.p)
  const wpn = h.wpn | 0
  const { branch, rank: r } = activeSkill(training, wpn)

  // Process newly spawned player shockwaves even if player swapped or ended swing
  if (r > 0 && Array.isArray(g.waves)) {
    for (const w of g.waves) {
      if (!w.playerWave || st.seenWaves.has(w)) continue
      st.seenWaves.add(w)
      if (wpn === 1 && branch === 1) {
        w.dmg = round(w.dmg * (r === 1 ? 1.2 : 1.38))
        w.life += r * 4
        w.maxLife += r * 4
      } else if (wpn === 3 && branch === 0) {
        w.dmg = round(w.dmg * (r === 1 ? 1.2 : 1.38))
        if (r === 2) {
          w.life += 6
          w.maxLife += 6
        }
      } else if (wpn === 3 && branch === 1) {
        w.dmg = max(1, round(w.dmg * (r === 1 ? 0.78 : 0.65)))
      }
    }
  }

  if (r <= 0) return

  const isNewStep = h.act === 'step' && (st.prevAct !== 'step' || h.age < st.prevAge)

  // 1. Modify newly initiated player swings (happens at age=0 before windup/hit frames)
  if (h.act === 'swing' && h.attack && !st.seenAttacks.has(h.attack)) {
    const a = h.attack
    st.seenAttacks.add(a)
    if (wpn === 0) {
      if (branch === 0) {
        // Serrated Frenzy: massive bleed (even extended), better rally & faster light/morph recovery; less poise, +stamina
        if ((a.bleed || 0) > 0) a.bleed = round(a.bleed * (r === 1 ? 1.35 : 1.7))
        else if (!a.air) a.bleed = r === 1 ? 16 : 30
        a.rallyMult = +((a.rallyMult ?? 0.38) * (r === 1 ? 1.14 : 1.26)).toFixed(3)
        if (!a.heavy && !a.air) h.span = max(a.wind + 8, h.span - (r === 1 ? 2 : 4))
        a.poise = max(1, round((a.poise || 1) * (r === 1 ? 0.82 : 0.68)))
        h.sp = max(0, h.sp - (r === 1 ? 2 : 3))
      } else {
        // Long Cleave: strong extended & morph power, heavy posture & morph stamina refund; loses bleed, slower folded recovery
        if (h.ext || a.morph) a.power = round(a.power * (r === 1 ? 1.18 : 1.34))
        a.poise = round((a.poise || 0) * (r === 1 ? 1.25 : 1.48))
        if (a.morph) {
          h.sp = min(s.stamina, h.sp + (r === 1 ? 6 : 12))
          if (r === 2) a.shieldBreak = true
        }
        a.bleed = r === 1 ? round((a.bleed || 0) * 0.5) : 0
        if (!h.ext && !a.heavy && !a.morph && !a.air) h.span += r === 1 ? 2 : 4
      }
    } else if (wpn === 1) {
      if (branch === 0) {
        // Silver Fencer: lethal 1H thrusts/dash/viscerals; weaker 2H Reliquary
        if (a.thrust || a.pierce || a.dashAttack || a.technique === 'silver') {
          a.power = round(a.power * (r === 1 ? 1.16 : 1.3))
          if (a.drive != null) a.drive += r === 1 ? 0.4 : 0.8
          else a.drive = (a.heavy ? 5.6 : a.dashAttack ? 4.8 : 3.9) + (r === 1 ? 0.4 : 0.8)
        } else if (!h.ext) {
          a.power = round(a.power * (r === 1 ? 1.08 : 1.16))
        }
        if (h.ext) {
          a.power = max(1, round(a.power * (r === 1 ? 0.84 : 0.72)))
          a.poise = max(1, round((a.poise || 1) * (r === 1 ? 0.78 : 0.62)))
        }
      } else {
        // Reliquary Bastion: armored 2H lights & heavy 2H power; dodge tradeoff handled on step
        if (h.ext) {
          a.playerArmor = true
          a.power = round(a.power * (r === 1 ? 1.2 : 1.38))
        }
      }
    } else if (wpn === 2) {
      if (branch === 0) {
        // Scourge Lash: whip power, high bleed, stamina refund on uncoiled contact; lower posture & longer recovery
        if (h.ext) a.power = round(a.power * (r === 1 ? 1.2 : 1.38))
        if ((a.bleed || 0) > 0) a.bleed = round(a.bleed * (r === 1 ? 1.35 : 1.65))
        else if (!a.air) a.bleed = r === 1 ? 12 : 22
        a.poise = max(1, round((a.poise || 1) * (r === 1 ? 0.78 : 0.62)))
        h.span += r === 1 ? 2 : 4
      } else {
        // Iron Censer: crush & shieldBreak on all swings, huge posture, faster charge; loses bleed & costlier whip
        a.shieldBreak = true
        a.crush = true
        a.poise = round((a.poise || 0) * (r === 1 ? 1.28 : 1.52))
        if (!h.ext || a.heavy) a.power = round(a.power * (r === 1 ? 1.15 : 1.28))
        a.bleed = r === 1 ? round((a.bleed || 0) * 0.5) : 0
        if (h.ext) h.sp = max(0, h.sp - (r === 1 ? 3 : 6))
      }
    } else if (wpn === 3) {
      if (branch === 0) {
        // Cathedral Anvil: massive heavy/plunge/wave power & 2H light armor; slower lights & heavier dodges
        if (a.heavy || a.charged) a.power = round(a.power * (r === 1 ? 1.2 : 1.38))
        if (h.ext) a.playerArmor = true
        if (!a.heavy && !a.air && !a.morph) {
          const dw = r === 1 ? 2 : 4
          a.wind += dw
          h.span += dw
        }
      } else {
        // Bellbreaker Mace: agile 1H mace power, stamina refund, faster recovery, rally & posture; weaker 2H Kirk
        if (!h.ext) {
          a.power = round(a.power * (r === 1 ? 1.1 : 1.2))
          h.sp = min(s.stamina, h.sp + (r === 1 ? 4 : 8))
          h.span = max(a.wind + 8, h.span - (r === 1 ? 3 : 5))
          a.rallyMult = +((a.rallyMult ?? 0.44) * (r === 1 ? 1.25 : 1.48)).toFixed(3)
          a.poise = round((a.poise || 0) * (r === 1 ? 1.22 : 1.4))
        } else {
          a.power = max(1, round(a.power * (r === 1 ? 0.82 : 0.7)))
        }
      }
    } else if (wpn === 4) {
      if (branch === 0) {
        // Arterial Waltz: massive bleed, longer dodge i-frames & stamina on flurry hits; lower raw power & poise
        if ((a.bleed || 0) > 0) a.bleed = round(a.bleed * (r === 1 ? 1.35 : 1.7))
        a.power = max(1, round(a.power * (r === 1 ? 0.9 : 0.82)))
        a.poise = max(1, round((a.poise || 1) * (r === 1 ? 0.75 : 0.55)))
      } else {
        // Mercy Executioner: lethal linked/dash/thrust & visceral power + heavy posture; less bleed & rally
        if (!h.ext || a.dashAttack || a.thrust) a.power = round(a.power * (r === 1 ? 1.2 : 1.38))
        if (a.heavy || a.technique) a.poise = round((a.poise || 0) * (r === 1 ? 1.18 : 1.35))
        a.bleed = round((a.bleed || 0) * (r === 1 ? 0.6 : 0.25))
        a.rallyMult = +((a.rallyMult ?? 0.52) * (r === 1 ? 0.75 : 0.55)).toFixed(3)
      }
    }
  }

  // 2. Reliquary Bastion R2 charged heavy radiates a rear sanctuary shockwave too
  if (
    wpn === 1 &&
    branch === 1 &&
    r === 2 &&
    h.act === 'swing' &&
    h.ext &&
    h.attack?.charged &&
    h.attack?.shockwave &&
    h.age === h.attack.wind &&
    !st.rearWaveFired.has(h.attack)
  ) {
    st.rearWaveFired.add(h.attack)
    const dir = -h.d
    const rear = {
      x: h.x + dir * 24,
      y: h.y - h.offset,
      vx: dir * 5.2,
      life: 26,
      maxLife: 26,
      dmg: round(40 * s.power * 1.38),
      dir,
      playerWave: true,
      hitSet: new Set()
    }
    st.seenWaves.add(rear)
    g.waves.push(rear)
    g.emit?.('shockwave', rear.x, rear.y, 1, dir)
  }

  // 3. Plunge attack bonus (Cathedral Anvil)
  if (wpn === 3 && branch === 0 && h.act === 'plunge' && h.attack && !st.seenPlunges.has(h.attack)) {
    st.seenPlunges.add(h.attack)
    h.attack.power = round(h.attack.power * (r === 1 ? 1.2 : 1.38))
  }

  // 4. Faster heavyCharge (Iron Censer & Cathedral Anvil), clamped < 23 so hunt.js chimes at 24
  if (
    h.act === 'heavyCharge' &&
    ((wpn === 2 && branch === 1) || (wpn === 3 && branch === 0))
  ) {
    st.chargeStep++
    if (h.chargeTicks < 23 && (r === 2 || st.chargeStep % 2 === 0)) {
      h.chargeTicks = min(23, h.chargeTicks + 1)
    }
  } else {
    st.chargeStep = 0
  }

  // 5. Quickstep modifiers & tradeoffs
  if (isNewStep) {
    if (wpn === 1 && branch === 0 && !h.ext) {
      h.sp = min(s.stamina, h.sp + (r === 1 ? 3 : 6))
    } else if (wpn === 1 && branch === 1) {
      h.stepIfr = max(5, h.stepIfr - (r === 1 ? 2 : 3))
      h.sp = max(0, h.sp - (r === 1 ? 3 : 5))
    } else if (wpn === 3 && branch === 0) {
      h.sp = max(0, h.sp - (r === 1 ? 3 : 5))
    } else if (wpn === 3 && branch === 1 && !h.ext) {
      h.sp = min(s.stamina, h.sp + (r === 1 ? 3 : 6))
    } else if (wpn === 4 && branch === 0) {
      h.stepIfr += r === 1 ? 2 : 4
    }
  }

  // 6. On-hit stamina refunds (Scourge Lash uncoiled whip & Arterial Waltz split/dash flurry)
  if (h.act === 'swing' && h.attack?.hit instanceof Set) {
    const a = h.attack
    let rec = st.attackHits.get(a)
    if (!rec) {
      rec = { count: 0, secondHit: false }
      st.attackHits.set(a, rec)
    }
    if (a.secondHit && !rec.secondHit) {
      rec.secondHit = true
      rec.count = 0
    }
    if (a.hit.size > rec.count) {
      const gained = a.hit.size - rec.count
      rec.count = a.hit.size
      if (wpn === 2 && branch === 0 && h.ext) {
        h.sp = min(s.stamina, h.sp + gained * (r === 1 ? 5 : 10))
        h.wait = min(h.wait, 14)
      } else if (wpn === 4 && branch === 0 && (h.ext || a.dashAttack)) {
        h.sp = min(s.stamina, h.sp + gained * (r === 1 ? 4 : 8))
        h.wait = min(h.wait, 12)
      }
    }
  }

  // 7. Guard / Deflect interactions (Silver Fencer counter window, Reliquary Bastion guard stamina)
  if (h.counterTime > st.prevCounterTime) {
    if (wpn === 1 && branch === 0) {
      h.counterTime += r === 1 ? 12 : 22
    } else if (wpn === 1 && branch === 1) {
      h.sp = min(s.stamina, h.sp + (r === 1 ? 12 : 24))
    }
  }
  if (wpn === 1 && branch === 1 && h.act === 'guard' && st.prevAct === 'guard' && h.sp < st.prevSp - 10) {
    h.sp = min(s.stamina, h.sp + (r === 1 ? 8 : 16))
  }

  // 8. Visceral Execution bonus damage (Silver Fencer & Mercy Executioner)
  const visceralBonus =
    wpn === 1 && branch === 0
      ? r === 1 ? 0.2 : 0.38
      : wpn === 4 && branch === 1
        ? r === 1 ? 0.24 : 0.45
        : 0
  if (visceralBonus > 0 && h.act === 'execute' && h.target) {
    if (h.age < 19) {
      st.execTarget = h.target
      st.execPreHp = h.target.hp
      st.execApplied = false
    } else if (h.age >= 19 && !st.execApplied && st.execTarget === h.target) {
      st.execApplied = true
      const dealt = st.execPreHp - h.target.hp
      const bonus = round(dealt * visceralBonus)
      if (dealt > 0 && bonus > 0 && h.target.hp > 0 && typeof g.hit === 'function') {
        g.hit(h.target, bonus, 0, 0, 'bonus')
      }
    }
  } else {
    st.execTarget = null
    st.execApplied = false
  }
}

// ---------- ENEMY & BOSS ADAPTIVE TACTICS ----------

function enemyBounds(e, g) {
  if (Array.isArray(e.roomBounds) && e.roomBounds.length === 2) return e.roomBounds
  if (e.type === 'rifle') return [e.home - 16, e.home + 16]
  if (e.miniboss) return [2672, 2830]
  if (e.boss) {
    if (e.type === 'cleric') return [2060, 2588]
    if (e.type === 'malakor') return [3730, 4390]
    return [2864, 3392]
  }
  if ((g.room != null && g.room >= 0) || (e.y !== 232 && e.y !== 384)) {
    return [e.home - 180, e.home + 180]
  }
  const lo =
    e.home >= 3600 ? 3590
      : e.home >= 1900 && e.home < 2060 ? 1860
        : e.home >= 2700 && e.home < 2860 ? 2700
          : e.y === 232 ? 34 : 1110
  const hi =
    e.home >= 3600 ? 3705
      : e.home >= 1900 && e.home < 2060 ? 2048
        : e.home >= 2700 && e.home < 2860 ? 2848
          : e.y === 232 ? 1055 : 1809
  return [max(e.home - 245, lo), min(e.home + 245, hi)]
}

function graveBlocks(g, e, x) {
  if (e.y !== 232 || (e.type === 'valen' && e.phase === 2) || e.type === 'cleric' || e.type === 'malakor') return false
  if (!Array.isArray(g.graves)) return false
  for (const gr of g.graves) {
    if (gr.hp > 0 && abs(x - gr.x) < 18) return true
  }
  return false
}

function nudgeEnemy(g, e, dx) {
  if (!dx || e.type === 'rifle') return false
  if (e.onPlatform && !Array.isArray(e.roomBounds)) return false
  if (e.offset > 10 && !e.miniboss && !e.onPlatform && e.variant !== 'gargoyle') return false
  const [lo, hi] = enemyBounds(e, g)
  const nx = bound(e.x + dx, lo, hi)
  if (abs(nx - e.x) < 0.05) return false
  if (graveBlocks(g, e, nx)) return false
  e.x = nx
  return true
}

function canStepPose(e) {
  if (e.type === 'rifle' || e.type === 'dog' || e.type === 'troll' || e.type === 'cleric') return false
  if (e.type === 'valen' && e.phase === 2) return false
  return true
}

function beforeTell(e) {
  if (e.act !== 'swing' || !e.attack) return false
  const a = e.attack
  if (a.desperation) return false
  if (a.kind === 'shot' || a.kind === 'volley' || a.kind === 'pillars' || a.kind === 'chant' || a.kind === 'leap' || a.kind === 'dive') {
    return false
  }
  return a.wind >= 28 && e.age >= 6 && e.age <= 10 && a.wind - e.age >= TELL_GUARD
}

// Observes ONLY completed/committed past player behavior (never g.pending or frame-0 actions).
function updatePatternMemory(g, st) {
  const h = g.h
  const mem = st.mem
  mem.closePressure *= 0.996
  mem.rangedHabit *= 0.996
  mem.retreatHabit *= 0.996
  mem.crouchHabit *= 0.996
  mem.airHabit *= 0.996
  mem.parryHabit *= 0.997

  if (!h || h.act === 'dead' || h.act === 'climb') {
    mem.crouchTicks = 0
    mem.airTicks = 0
    return
  }

  let nearest = null
  let nearestDist = Infinity
  for (const e of g.enemies) {
    if (e.hp <= 0 || !e.awake || abs(e.y - h.y) >= 26) continue
    const d = abs(e.x - h.x)
    if (d < nearestDist) {
      nearestDist = d
      nearest = e
    }
  }
  if (!nearest) {
    mem.crouchTicks = 0
    mem.airTicks = 0
    return
  }

  // Record melee pressure only once a swing is well committed (age >= 12)
  if (h.act === 'swing' && h.age >= 12 && h.attack && mem.recordedSwing !== h.attack) {
    mem.recordedSwing = h.attack
    if (nearestDist < 88) mem.closePressure = min(5, mem.closePressure + 1.0)
  }

  // Record ranged weapon usage after commit (age >= 14)
  if ((h.act === 'gun' || h.act === 'bomb') && h.age >= 14 && g.time - mem.recordedRangedTick > 16) {
    mem.recordedRangedTick = g.time
    mem.rangedHabit = min(5, mem.rangedHabit + 1.15)
  }
  if (nearestDist > 135) {
    mem.rangedHabit = min(5, mem.rangedHabit + 0.012)
  }

  // Record evasive retreats after commit (age >= 10)
  if (h.act === 'step' && h.age >= 10 && g.time - mem.recordedStepTick > 14) {
    const dirToFoe = signTo(nearest.x - h.x)
    const movingAway = h.backstep || h.vx * dirToFoe < -0.5
    if (movingAway) {
      mem.recordedStepTick = g.time
      mem.retreatHabit = min(5, mem.retreatHabit + 1.0)
    }
  }

  // Record sustained crouch habit (>= 14 ticks)
  if (h.crouch) {
    mem.crouchTicks++
    if (mem.crouchTicks >= 14) mem.crouchHabit = min(5, mem.crouchHabit + 0.045)
  } else {
    mem.crouchTicks = 0
  }

  // Record sustained aerial/jump habit
  if (h.offset > 22) {
    mem.airTicks++
    if (mem.airTicks >= 10) mem.airHabit = min(5, mem.airHabit + 0.035)
  } else {
    mem.airTicks = 0
  }
}

function maybeFeint(g, e, est, mem, dist, dir) {
  if (!beforeTell(e)) return false
  if (est.feintCd > 0 || est.afterFeint) return false
  const a = e.attack
  if (dist < 20 || dist > a.reach + 36) return false

  const kind = a.kind
  let want = false
  if (e.type === 'valen' && e.phase === 1 && (kind === 'spin' || kind === 'combo')) {
    want = mem.parryHabit >= 0.8 || mem.closePressure >= 1.7 || (e.sequence >= 2 && e.sequence % 3 === 0)
  } else if (e.type === 'malakor' && kind === 'flail') {
    want = mem.parryHabit >= 0.8 || mem.closePressure >= 1.6 || (e.sequence >= 2 && e.sequence % 4 === 1)
  } else if (e.type === 'cleric' && e.phase === 2 && kind === 'sweep') {
    want = (mem.parryHabit >= 1.1 || mem.closePressure >= 2.2) && e.sequence % 3 === 2
  } else if ((e.type === 'saw' || e.type === 'fork') && !e.miniboss && (kind === 'cleave' || kind === 'combo' || kind === 'poke' || kind === 'charge')) {
    want = e.sequence >= 2 && (mem.parryHabit >= 0.9 || mem.closePressure >= 2.0 || e.sequence % 3 === 0)
  }

  if (!want) return false

  est.feintCd = e.boss ? (e.type === 'cleric' ? 280 : 210) : 260
  est.afterFeint = true
  est.feintQueuedFollowup = true

  const [lo, hi] = enemyBounds(e, g)
  const backDir = -dir
  const roomBack = backDir > 0 ? hi - e.x : e.x - lo

  if (canStepPose(e)) {
    let stepDir = backDir
    if (roomBack < 36) {
      if (e.boss) {
        const center = (lo + hi) * 0.5
        stepDir = center >= e.x ? 1 : -1
      } else {
        // Cornered mob: abort cleanly into ready idle rather than stepping into wall
        g.act(e, 'idle', 0)
        e.delay = 10
        g.emit?.('swoosh', e.x, e.y - 26 - e.offset, 2, e.d)
        return true
      }
    }
    g.act(e, 'step', e.type === 'malakor' ? 15 : 13, { stepDir })
    e.delay = e.boss ? 8 : 11
    g.emit?.('swoosh', e.x, e.y - 26 - e.offset, 2, e.d)
    return true
  }

  // Cleric P2 paw-check feint: brief recoil reset before honest heavy follow-up
  g.act(e, 'idle', 0)
  nudgeEnemy(g, e, backDir * 6)
  e.delay = 10
  g.emit?.('swoosh', e.x, e.y - 44, 3, e.d)
  return true
}

function maybeRetreatOnWound(g, e, est, dist, dir) {
  if (e.act !== 'idle' || est.retreatCd > 0) return false
  if (e.type === 'rifle' || e.type === 'troll' || e.type === 'cleric' || e.miniboss) return false

  const maxRange = e.variant === 'cantor' ? 128 : e.boss ? 86 : 78
  if (dist > maxRange) return false

  const exitedHurt = est.prevAct === 'hurt'
  const heavyBurst = est.recentDmg >= e.max * (e.boss ? 0.08 : 0.18)
  const multiHit = est.recentHits >= 2
  const criticalDrop = !est.woundedOnce && e.hp > 0 && e.hp <= e.max * 0.45 && est.recentDmg > 0

  const trigger =
    criticalDrop ||
    (e.boss && (heavyBurst || multiHit)) ||
    (exitedHurt && (heavyBurst || multiHit)) ||
    (e.variant === 'cantor' && est.recentDmg > 0)

  if (!trigger) return false

  if (e.hp <= e.max * 0.45) est.woundedOnce = true
  est.recentDmg = 0
  est.recentHits = 0
  est.retreatCd = e.boss ? 165 : 195

  // Hounds / Valen P2 beast lack a biped 'step' animation: use crisp bounded stalk-back
  if (!canStepPose(e)) {
    est.backoffTicks = e.boss ? 14 : 16
    e.delay = max(e.delay, e.boss ? 16 : 18)
    return true
  }

  const [lo, hi] = enemyBounds(e, g)
  let stepDir = -dir
  const roomBack = stepDir > 0 ? hi - e.x : e.x - lo
  if (roomBack < 40) {
    if (e.boss) {
      // Cornered Valen P1 / Malakor escapes cleanly toward arena center
      const center = (lo + hi) * 0.5
      stepDir = center >= e.x ? 1 : -1
    } else {
      return false
    }
  }

  // Valen P1 prefers putting an intact tombstone between himself and the hunter when retreating
  if (e.type === 'valen' && e.phase === 1 && Array.isArray(g.graves)) {
    const coverGrave = g.graves.find(gr => gr.hp > 0 && (gr.x - e.x) * stepDir > 18 && (gr.x - e.x) * stepDir < 64)
    if (coverGrave) {
      const beyond = coverGrave.x + stepDir * 22
      if (beyond > lo + 12 && beyond < hi - 12) {
        g.act(e, 'step', 16, { stepDir })
        e.delay = max(e.delay, 12)
        g.emit?.('dodge', e.x, e.y)
        return true
      }
    }
  }

  g.act(e, 'step', e.type === 'malakor' ? 16 : e.variant === 'cantor' ? 15 : 14, { stepDir })
  e.delay = max(e.delay, e.boss ? 12 : 14)
  g.emit?.('dodge', e.x, e.y)
  return true
}

function coordinateSquad(g, st, mem) {
  const h = g.h
  const squad = []
  for (const e of g.enemies) {
    if (e.hp <= 0 || !e.awake || e.boss || e.miniboss || e.lurking) continue
    if (abs(e.y - h.y) >= 26) continue
    squad.push(e)
  }

  // Solo knight riposte timing & disciplined spacing
  if (squad.length === 1) {
    const e = squad[0]
    const est = getEnemyState(st, e)
    est.role = 'solo'
    const dist = abs(h.x - e.x)
    const dir = signTo(h.x - e.x)
    // If Knight's shield just blocked a player strike, ready a clean counter-riposte
    if (e.variant === 'knight' && e.act === 'idle' && (e.shieldBreak || 0) <= 0 && e.flash === 2 && e.hp === est.prevHp && h.act === 'swing') {
      e.delay = min(e.delay, 6)
    }
    if (e.act === 'idle' && est.backoffTicks > 0) {
      est.backoffTicks--
      nudgeEnemy(g, e, -dir * min(1.5, e.speed * 0.85))
    } else if (e.act === 'idle' && mem.rangedHabit >= 1.8 && dist > e.range + 22 && e.speed > 0 && e.variant !== 'cantor') {
      nudgeEnemy(g, e, dir * min(0.55, e.speed * 0.35))
    }
    return
  }

  if (squad.length < 2) return

  const melee = []
  const supports = []
  for (const e of squad) {
    if (e.type === 'rifle' || e.variant === 'cantor') supports.push(e)
    else melee.push(e)
  }

  // Pick a single point Vanguard for clean cadence & anti-overlap
  let vanguard = null
  let bestScore = -1e9
  for (const e of melee) {
    const dist = abs(h.x - e.x)
    let score = -dist * 0.25 + (e.hp / max(1, e.max)) * 18
    if (e.variant === 'knight' && (e.shieldBreak || 0) <= 0) score += 52
    else if (e.type === 'troll') score += 42
    else if (e.type === 'fork') score += 20
    if (e.act === 'swing' && e.attack && e.age <= e.attack.wind + 8) score += 65
    if (e.act === 'hurt' || e.act === 'kneel' || e.act === 'step') score -= 85
    if (score > bestScore) {
      bestScore = score
      vanguard = e
    }
  }

  const vanActive =
    vanguard &&
    vanguard.act === 'swing' &&
    vanguard.attack &&
    vanguard.age <= vanguard.attack.wind + 8
  const vanRecovering =
    vanguard &&
    ((vanguard.act === 'swing' && vanguard.attack && vanguard.age > vanguard.attack.wind + 8) ||
      vanguard.act === 'step' ||
      vanguard.act === 'hurt')
  const vanDist = vanguard ? abs(h.x - vanguard.x) : 999
  const vanSide = vanguard ? signTo(vanguard.x - h.x) : 1

  for (const e of melee) {
    const est = getEnemyState(st, e)
    const dist = abs(h.x - e.x)
    const dir = signTo(h.x - e.x)

    if (e === vanguard) {
      est.role = 'vanguard'
      if (e.variant === 'knight' && e.act === 'idle' && (e.shieldBreak || 0) <= 0 && e.flash === 2 && e.hp === est.prevHp && h.act === 'swing') {
        e.delay = min(e.delay, 6)
      }
      if (e.act === 'idle' && est.backoffTicks > 0) {
        est.backoffTicks--
        nudgeEnemy(g, e, -dir * min(1.4, e.speed * 0.8))
      } else if (e.act === 'idle' && e.variant === 'knight' && (e.shieldBreak || 0) <= 0) {
        // Shielded knight screens behind-the-line support or wounded allies
        const protectedAlly = squad.find(
          o =>
            o !== e &&
            (o.variant === 'cantor' || o.hp < o.max * 0.65) &&
            signTo(o.x - h.x) === signTo(e.x - h.x) &&
            abs(o.x - h.x) > dist - 6
        )
        if (protectedAlly && dist < 44) {
          nudgeEnemy(g, e, -dir * 0.5)
        } else if (mem.rangedHabit >= 1.8 && dist > e.range + 16) {
          nudgeEnemy(g, e, dir * 0.5)
        }
      } else if (e.act === 'idle' && mem.rangedHabit >= 1.8 && dist > e.range + 22 && e.speed > 0) {
        nudgeEnemy(g, e, dir * min(0.55, e.speed * 0.35))
      }
      continue
    }

    // Flanker / Harrier role: staggered spacing & rhythmic baton handoff
    est.role = 'flanker'
    if (e.act === 'idle' && est.backoffTicks > 0) {
      est.backoffTicks--
      nudgeEnemy(g, e, -dir * min(1.5, e.speed * 0.85))
      continue
    }

    const sameSide = signTo(e.x - h.x) === vanSide
    if (vanActive) {
      // Never stack simultaneous overlapping attacks from flankers while vanguard commits
      e.delay = max(e.delay, 12)
      if (e.act === 'idle' && e.speed > 0) {
        const wantDist = sameSide ? bound(vanDist + 34, e.range + 16, e.range + 52) : e.range + 14
        if (dist < wantDist - 4) nudgeEnemy(g, e, -dir * min(1.0, e.speed * 0.7))
        else if (dist > wantDist + 14) nudgeEnemy(g, e, dir * min(0.75, e.speed * 0.5))
      }
    } else if (vanRecovering) {
      // Baton handoff: flanker steps into the opening cleanly
      e.delay = min(e.delay, 6)
    } else if (sameSide && e.act === 'idle' && vanguard && dist < vanDist + 24 && e.speed > 0) {
      // Maintain readable formation depth behind vanguard
      e.delay = max(e.delay, 8)
      nudgeEnemy(g, e, -dir * min(0.85, e.speed * 0.6))
    }
  }

  // Support role: Cantor backline spacing + triage chant; Rifleman clean firing lanes
  for (const e of supports) {
    const est = getEnemyState(st, e)
    est.role = 'support'
    const dist = abs(h.x - e.x)
    const dir = signTo(h.x - e.x)

    if (e.variant === 'cantor') {
      const hasFrontAlly = melee.some(m => abs(m.x - h.x) < dist + 14)
      if (e.act === 'idle' && est.backoffTicks > 0) {
        est.backoffTicks--
        nudgeEnemy(g, e, -dir * 1.1)
      } else if (e.act === 'idle' && hasFrontAlly && dist < 96) {
        nudgeEnemy(g, e, -dir * 0.9)
      }
      const woundedAlly = melee.some(m => m.hp < m.max * 0.85 && abs(m.x - e.x) < 210)
      if (e.act === 'idle' && e.chantCd <= 0 && woundedAlly && dist <= 175) {
        e.delay = min(e.delay, 4)
      }
    } else if (e.type === 'rifle') {
      // Hold fire while a melee ally is directly in the melee clash; shoot cleanly in gaps
      if (vanActive && vanguard && abs(vanguard.x - e.x) < dist) {
        e.delay = max(e.delay, 8)
      } else if (vanRecovering && dist > 65 && dist < 235) {
        e.delay = min(e.delay, 10)
      }
    }
  }
}

function bDmg(e, mult) {
  return round(e.damage * mult * (e.buffTimer > 0 ? 1.2 : 1))
}

function launchBossAttack(g, e, est, spec, dir) {
  e.d = dir
  const out = { ...spec, hit: false, hit2: false, hit3: false, hit4: false }
  if (e.earlyStep && out.kind !== 'pillars' && !out.desperation) {
    out.wind += 8
    out.span += 8
    out.held = true
    e.earlyStep = false
  }
  e.sequence = (e.sequence || 0) + 1
  e.lastMove = out.kind
  est.afterFeint = false
  est.feintQueuedFollowup = false
  e.vx = 0
  g.act(e, 'swing', out.span, out)
}

function directBoss(g, e, est, mem) {
  const h = g.h
  if (!e.boss || !e.awake || e.hp <= 0 || h.act === 'dead' || h.act === 'climb') return
  if (abs(h.y - e.y) >= 26) return
  // Never interfere with kneeling, hurt, phase transition, or unique desperation!
  if (e.act === 'kneel' || e.act === 'hurt' || e.act === 'change') return
  if (e.desperationReady && !e.desperationUsed) return

  const dx = h.x - e.x
  const dist = abs(dx)
  const dir = signTo(dx)
  const phase = e.phase === 2

  // 1. Pre-tell feint check while winding up (strictly before glint/unparryable)
  // Also reserve a brief post-recovery beat on signature finishers (pillars / flurry) so boss can space cleanly instead of instant-chaining.
  if (e.act === 'swing') {
    if (e.type === 'malakor' && e.attack?.kind === 'pillars' && e.age >= e.span - 2 && dist < 115 && g.pillars?.length > 0) {
      e.delay = max(e.delay, 14)
      return
    }
    if (e.type === 'valen' && phase && e.attack?.kind === 'flurry' && e.age >= e.span - 2 && dist < 76) {
      e.delay = max(e.delay, 16)
      return
    }
    maybeFeint(g, e, est, mem, dist, dir)
    return
  }

  if (e.act !== 'idle') return

  // 2. Boss-specific post-exchange movement & wound adaptations
  if (e.type === 'cleric') {
    if (e.limbsBroken > est.limbAdapted) {
      est.limbAdapted = e.limbsBroken
      est.backoffTicks = 12
      e.delay = max(e.delay, 12)
    }
  } else if (e.type === 'valen') {
    if (!phase && maybeRetreatOnWound(g, e, est, dist, dir)) return
    if (phase) {
      if (est.prevAct === 'swing' && est.prevAttack?.kind === 'flurry' && dist < 76) {
        est.backoffTicks = 12
        e.delay = max(e.delay, 16)
      } else if (maybeRetreatOnWound(g, e, est, dist, dir)) {
        return
      }
    }
  } else if (e.type === 'malakor') {
    if (est.prevAct === 'swing' && est.prevAttack?.kind === 'pillars' && dist < 115 && g.pillars?.length > 0) {
      const [lo, hi] = enemyBounds(e, g)
      let stepDir = -dir
      const roomBack = stepDir > 0 ? hi - e.x : e.x - lo
      if (roomBack < 48) stepDir = (lo + hi) * 0.5 >= e.x ? 1 : -1
      g.act(e, 'step', 16, { stepDir })
      e.delay = max(e.delay, 14)
      g.emit?.('dodge', e.x, e.y)
      return
    }
    if (maybeRetreatOnWound(g, e, est, dist, dir)) return
  }

  // Smooth bounded pacing back-off (for Cleric limb-guard & Valen P2 beast stalking)
  if (est.backoffTicks > 0) {
    est.backoffTicks--
    nudgeEnemy(g, e, -dir * (e.type === 'valen' ? 1.7 : 1.1))
    return
  }

  // 3. Adaptive Boss Attack Selection when ready to strike (delay <= 1)
  if (e.delay > 1) return

  if (e.type === 'cleric') {
    if (est.feintQueuedFollowup && dist <= 112) {
      const spec = phase && dist < 94
        ? { kind: 'rampage', wind: 30, span: 74, reach: 92, parryable: true, armor: true, low: false, dmg: bDmg(e, 0.85), secondWave: true }
        : { kind: 'slam', wind: phase ? 38 : 48, span: phase ? 64 : 78, reach: 94, parryable: false, armor: true, low: true, dmg: bDmg(e, 1.15), wave: true }
      launchBossAttack(g, e, est, spec, dir)
      return
    }
    if (mem.closePressure >= 1.8 && dist < 64 && e.lastMove !== 'backhand') {
      launchBossAttack(g, e, est, {
        kind: 'backhand', wind: phase ? 26 : 32, span: phase ? 50 : 58, reach: 78,
        parryable: true, armor: false, low: false, dmg: bDmg(e, 0.8), reverse: true
      }, dir)
      return
    }
    if ((mem.rangedHabit >= 1.6 || mem.retreatHabit >= 1.6) && dist >= 105 && dist <= 180 && e.lastMove !== 'leap') {
      launchBossAttack(g, e, est, {
        kind: 'leap', wind: phase ? 34 : 42, span: phase ? 60 : 72, reach: 88,
        parryable: false, armor: true, low: false, dmg: bDmg(e, 1.1),
        leap: dir * min(138, max(54, dist - 18)), wave: true
      }, dir)
      return
    }
    if (e.broken && phase && dist < 92 && e.lastMove !== 'tremor' && e.sequence % 3 === 1) {
      launchBossAttack(g, e, est, {
        kind: 'tremor', wind: 40, span: 72, reach: 94,
        parryable: false, armor: true, low: true, dmg: bDmg(e, 1.15), twinWave: true
      }, dir)
      return
    }
    return
  }

  if (e.type === 'valen') {
    if (!phase) {
      if (est.feintQueuedFollowup) {
        if (dist > 72 && dist <= 230) {
          if (e.ext) { e.ext = false; g.emit?.('shing', e.x + 10 * dir, e.y - 28) }
          launchBossAttack(g, e, est, {
            kind: 'shot', wind: 28, span: 54, reach: 240,
            parryable: false, armor: false, low: false, dmg: bDmg(e, 0.85)
          }, dir)
          return
        }
        if (dist <= 78) {
          const spec = e.ext
            ? { kind: 'spin', wind: 36, span: 66, reach: 76, parryable: true, armor: true, low: false, dmg: bDmg(e, 1.2), reverse: true }
            : { kind: 'combo', wind: 28, span: 64, reach: 58, parryable: true, armor: false, low: false, dmg: bDmg(e, 0.85), reverse: false }
          launchBossAttack(g, e, est, spec, dir)
          return
        }
      }
      if ((mem.rangedHabit >= 1.5 || mem.retreatHabit >= 1.5) && dist > 86 && dist <= 235 && e.lastMove !== 'shot') {
        if (e.ext) { e.ext = false; g.emit?.('shing', e.x + 10 * dir, e.y - 28) }
        launchBossAttack(g, e, est, {
          kind: 'shot', wind: 28, span: 54, reach: 240,
          parryable: false, armor: false, low: false, dmg: bDmg(e, 0.85)
        }, dir)
        return
      }
      if (mem.closePressure >= 1.8 && dist < 68 && e.lastMove !== 'spin' && e.lastMove !== 'overhead') {
        if (!e.ext) { e.ext = true; g.emit?.('shing', e.x + 10 * dir, e.y - 28) }
        const spec = e.sequence % 2 === 0
          ? { kind: 'spin', wind: 36, span: 66, reach: 76, parryable: true, armor: true, low: false, dmg: bDmg(e, 1.2), reverse: true }
          : { kind: 'overhead', wind: 40, span: 72, reach: 74, parryable: false, armor: true, low: false, dmg: bDmg(e, 1.3), reverse: false }
        launchBossAttack(g, e, est, spec, dir)
        return
      }
    } else {
      if ((mem.rangedHabit >= 1.5 || mem.retreatHabit >= 1.5) && dist >= 72 && dist <= 165 && e.lastMove !== 'leap') {
        launchBossAttack(g, e, est, {
          kind: 'leap', wind: 26, span: 52, reach: 68,
          parryable: false, armor: true, low: false, dmg: bDmg(e, 1.15),
          leap: dir * min(126, max(48, dist - 14)), wave: true
        }, dir)
        return
      }
      if (mem.closePressure >= 2.0 && dist < 68 && e.lastMove !== 'rend') {
        launchBossAttack(g, e, est, {
          kind: 'rend', wind: 24, span: 50, reach: 68,
          parryable: true, armor: true, low: false, dmg: bDmg(e, 1), reverse: true
        }, dir)
        return
      }
    }
    return
  }

  if (e.type === 'malakor') {
    if (est.feintQueuedFollowup) {
      if (dist <= 98) {
        launchBossAttack(g, e, est, {
          kind: 'lance', wind: 36, span: 66, reach: 92,
          parryable: false, armor: true, low: false, dmg: bDmg(e, 1.1)
        }, dir)
        return
      }
      if (dist <= 240) {
        launchBossAttack(g, e, est, {
          kind: 'volley', wind: 34, span: 60, reach: 260,
          parryable: false, armor: false, low: false, dmg: bDmg(e, 0.75)
        }, dir)
        return
      }
    }
    if (mem.crouchHabit >= 1.3 && dist <= 92) {
      if (phase && e.lastMove !== 'surge') {
        launchBossAttack(g, e, est, {
          kind: 'surge', wind: 38, span: 70, reach: 84,
          parryable: false, armor: true, low: true, dmg: bDmg(e, 1.2), twinWave: true
        }, dir)
        return
      }
      if (!phase && e.lastMove !== 'flail') {
        launchBossAttack(g, e, est, {
          kind: 'flail', wind: 36, span: 64, reach: 86,
          parryable: true, armor: false, low: false, dmg: bDmg(e, 1)
        }, dir)
        return
      }
    }
    if ((mem.rangedHabit >= 1.6 || mem.retreatHabit >= 1.6) && dist >= 108 && dist <= 185) {
      if (phase && e.lastMove !== 'dive') {
        launchBossAttack(g, e, est, {
          kind: 'dive', wind: 32, span: 62, reach: 86,
          parryable: true, armor: true, low: false, dmg: bDmg(e, 1.1),
          leap: dir * min(148, max(64, dist - 12))
        }, dir)
        return
      }
      if (!phase && e.lastMove !== 'volley') {
        launchBossAttack(g, e, est, {
          kind: 'volley', wind: 34, span: 60, reach: 260,
          parryable: false, armor: false, low: false, dmg: bDmg(e, 0.75)
        }, dir)
        return
      }
    }
  }
}

export function tactics(g) {
  if (!g || !g.p || !g.h) return
  const training = ensureTraining(g)
  if (g.freeze > 0 || g.victory) return

  const st = getHuntState(g)
  const h = g.h

  // 1. Apply persistent weapon branch skills & tradeoffs
  applyWeaponSkills(g, st, training)

  // 2. Update rolling memory of completed/committed hunter patterns (no input reading)
  updatePatternMemory(g, st)

  // 3. Per-enemy wound tracking, cooldowns, pre-tell feints, retreat-on-wound, and boss patterns
  const mem = st.mem
  const enemies = Array.isArray(g.enemies) ? g.enemies : []

  for (const e of enemies) {
    const est = getEnemyState(st, e)
    if (est.retreatCd > 0) est.retreatCd--
    if (est.feintCd > 0) est.feintCd--
    if (est.woundTimer > 0) {
      est.woundTimer--
      if (est.woundTimer === 0) {
        est.recentDmg = 0
        est.recentHits = 0
      }
    }

    // Track parry/kneel completions into past-exchange memory
    if (e.act === 'kneel' && est.prevAct !== 'kneel' && e.hp > 0) {
      mem.parryHabit = min(5, mem.parryHabit + 1.35)
    }

    // Track wounds taken since last tick
    if (e.hp < est.prevHp) {
      est.recentDmg += est.prevHp - e.hp
      est.recentHits++
      est.woundTimer = 115
    }

    // Clear post-feint flag once a fresh genuine swing starts
    if (est.afterFeint && e.act === 'swing' && e.attack !== est.prevAttack) {
      est.afterFeint = false
      est.feintQueuedFollowup = false
    }

    if (e.hp > 0 && e.awake && !e.lurking && h.act !== 'dead' && h.act !== 'climb' && abs(h.y - e.y) < 26) {
      const dist = abs(h.x - e.x)
      const dir = signTo(h.x - e.x)
      // Reserve a recovery beat when exiting 'hurt' wounded so retreat-on-wound fires cleanly instead of instant re-attack
      if (e.act === 'hurt' && e.age >= e.span - 2 && est.retreatCd <= 0 && (est.recentDmg >= e.max * 0.18 || est.recentHits >= 2 || (!est.woundedOnce && e.hp <= e.max * 0.45))) {
        e.delay = max(e.delay, 8)
      }
      if (e.boss) {
        directBoss(g, e, est, mem)
      } else {
        if (e.act === 'swing') {
          maybeFeint(g, e, est, mem, dist, dir)
        } else if (e.act === 'idle') {
          maybeRetreatOnWound(g, e, est, dist, dir)
        }
      }
    }

    est.prevHp = e.hp
    est.prevAct = e.act
    est.prevAttack = e.attack
  }

  // 4. Squad coordination: Vanguard / Flanker / Support roles, shield screen, spacing & baton handoff
  if (h.act !== 'dead' && h.act !== 'climb') {
    coordinateSquad(g, st, mem)
  }

  // Snapshot hero state for next tick comparisons
  st.prevAct = h.act
  st.prevAge = h.age
  st.prevCounterTime = h.counterTime || 0
  st.prevSp = h.sp || 0
}
