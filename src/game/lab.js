// Opt-in deterministic combat testing lab built directly on real Hunt logic.
// Zero DOM dependencies so the exact same catalog and runner execute in Node and browser.
import {
  Hunt, blank, stats, weaponStance,
  hunterBox, enemyBox, bladeOf, enemyStrikePhases, enemyVolumes
} from './hunt.js'

const { abs, max, min, round } = Math

export const LAB_WEAPONS = [
  { id: 0, name: 'Saw Cleaver', forms: ['Folded', 'Extended'] },
  { id: 1, name: 'Greatblade', forms: ['Silver 1H', 'Reliquary 2H'] },
  { id: 2, name: 'Chain Flail', forms: ['Coiled', 'Uncoiled'] },
  { id: 3, name: 'Church Hammer', forms: ['Mace 1H', 'Kirk 2H'] },
  { id: 4, name: 'Twin Blades', forms: ['Linked 1H', 'Split 2H'] }
]

export const LAB_SCENARIOS = [
  { id: 'idle', name: 'Idle (Baseline)', defaultLead: 0, desc: 'Stand still to verify hit connect, damage, hitstop, and knockback' },
  { id: 'dodge_fwd', name: 'Dodge Forward', defaultLead: 4, desc: 'Forward quickstep timed before active strike' },
  { id: 'dodge_back', name: 'Backstep', defaultLead: 4, desc: 'Neutral backstep timed before active strike' },
  { id: 'block', name: 'Block (2H Guard)', defaultLead: 14, requiredStance: '2H', preset: { wpn: 1, ext: true }, desc: 'Guards into standard block window (age > 9) using equipped 2H form (or opt-in Reliquary 2H preset)' },
  { id: 'deflect', name: 'Perfect Deflect', defaultLead: 3, requiredStance: '2H', preset: { wpn: 1, ext: true }, desc: 'Guards into perfect deflect window (age <= 9) using equipped 2H form (or opt-in Reliquary 2H preset)' },
  { id: 'jump', name: 'Jump', defaultLead: 12, desc: 'Jump timed to clear low slams and ground shockwaves' },
  { id: 'crouch', name: 'Crouch / Duck', defaultLead: 12, desc: 'Hold crouch through attack to duck chest-high shots and horizontal lances' },
  { id: 'parry', name: 'Pistol Parry', defaultLead: 3, requiredStance: '1H', preset: { wpn: 0, ext: false }, desc: 'Fires pistol on gold-star parry window using equipped 1H form (or opt-in Saw Cleaver 1H preset)' },
  { id: 'attack_light', name: 'Light Attack', defaultLead: 8, desc: 'Light strike timed to trade or interrupt during windup' },
  { id: 'attack_heavy', name: 'Heavy Attack', defaultLead: 14, desc: 'Heavy strike timed to test armor trade, poise break, or punish' }
]

function weaponLabel(wpn, ext) {
  const w = LAB_WEAPONS[max(0, min(4, wpn | 0))] || LAB_WEAPONS[0]
  return `${w.name} (${w.forms[ext ? 1 : 0]})`
}

// Helper to build attack spec matching Hunt.pickAttack verbatim.
const atk = (id, label, defaultDist, spec, opts = {}) => ({
  id,
  label,
  defaultDist,
  special: !!opts.special,
  transform: !!opts.transform,
  enemyExt: opts.enemyExt ?? null,
  enemyOffset: opts.enemyOffset ?? null,
  heroOffset: opts.heroOffset ?? 0,
  spec: {
    hit: false, hit2: false, hit3: false, hit4: false,
    ...spec
  }
})

// Every enemy base type, perched variant, roster variant, miniboss, and all 3 bosses in both phases.
export const LAB_ACTORS = [
  {
    id: 'torch', name: 'Torch Mob', group: 'Base Enemies',
    type: 'torch', variant: null, boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 16,
    attacks: [
      atk('sweep', 'Torch Sweep', 34, { kind: 'sweep', wind: 32, span: 58, reach: 42, parryable: true, armor: false, low: false, dmg: 16, reverse: false }),
      atk('blaze', 'Blaze Sweep (Fire)', 36, { kind: 'blaze', wind: 42, span: 72, reach: 44, parryable: true, armor: false, low: true, dmg: 16, reverse: true }, { special: true })
    ]
  },
  {
    id: 'saw', name: 'Saw Mob', group: 'Base Enemies',
    type: 'saw', variant: null, boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 20,
    attacks: [
      atk('combo', 'Saw 2-Hit Combo', 36, { kind: 'combo', wind: 30, span: 68, reach: 46, parryable: true, armor: false, low: false, dmg: 17, reverse: false }),
      atk('cleave', 'Armored Cleave', 40, { kind: 'cleave', wind: 42, span: 72, reach: 50, parryable: true, armor: true, low: false, dmg: 25, reverse: false }, { special: true })
    ]
  },
  {
    id: 'fork', name: 'Pitchfork Mob', group: 'Base Enemies',
    type: 'fork', variant: null, boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 20,
    attacks: [
      atk('poke', 'Pitchfork Poke', 44, { kind: 'poke', wind: 28, span: 52, reach: 56, parryable: true, armor: false, low: false, dmg: 20, reverse: true }),
      atk('charge', 'Armored Charge', 56, { kind: 'charge', wind: 38, span: 70, reach: 64, parryable: true, armor: true, low: true, dmg: 23, reverse: false }, { special: true })
    ]
  },
  {
    id: 'rifle', name: 'Musketeer (Street)', group: 'Base Enemies',
    type: 'rifle', variant: null, boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 17,
    attacks: [
      atk('shot', 'Musket Shot', 110, { kind: 'shot', wind: 52, span: 78, reach: 240, parryable: false, armor: false, low: false, dmg: 17 }),
      atk('bayonet', 'Bayonet Thrust', 30, { kind: 'bayonet', wind: 22, span: 46, reach: 42, parryable: true, armor: false, low: false, dmg: 14 }, { special: true })
    ]
  },
  {
    id: 'rifle_perch', name: 'Musketeer (Perch)', group: 'Base Enemies',
    type: 'rifle', variant: null, boss: false, phase: 1,
    x: 786, y: 232, offset: 32, dmgBase: 17,
    attacks: [
      atk('shot_street', 'Musket Shot vs Street', 100, { kind: 'shot', wind: 52, span: 78, reach: 240, parryable: false, armor: false, low: false, dmg: 17 }),
      atk('bayonet_perch', 'Bayonet (On Perch)', 20, { kind: 'bayonet', wind: 22, span: 46, reach: 42, parryable: true, armor: false, low: false, dmg: 14 }, { heroOffset: 32, special: true })
    ]
  },
  {
    id: 'dog', name: 'Rabid Hound', group: 'Base Enemies',
    type: 'dog', variant: null, boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 13,
    attacks: [
      atk('bite', 'Snap Bite', 30, { kind: 'bite', wind: 24, span: 50, reach: 40, parryable: true, armor: false, low: true, dmg: 13 }),
      atk('leap', 'Lunge Leap', 72, { kind: 'leap', wind: 28, span: 54, reach: 46, parryable: false, armor: false, low: true, dmg: 13, leap: -62 }, { special: true })
    ]
  },
  {
    id: 'troll', name: 'Brick Troll', group: 'Base Enemies',
    type: 'troll', variant: null, boss: false, phase: 1,
    x: 1500, y: 384, offset: 0, dmgBase: 34,
    attacks: [
      atk('slam', 'Overhead Slam (Wave)', 52, { kind: 'slam', wind: 52, span: 86, reach: 72, parryable: false, armor: true, low: true, dmg: 34, wave: true }, { special: true }),
      atk('sweep', 'Brick Sweep', 48, { kind: 'sweep', wind: 42, span: 72, reach: 64, parryable: true, armor: false, low: false, dmg: 29, reverse: true }),
      atk('charge', 'Bull Charge', 92, { kind: 'charge', wind: 44, span: 78, reach: 60, parryable: false, armor: true, low: false, dmg: 32, leap: -80 }, { special: true })
    ]
  },
  {
    id: 'fork:knight', name: 'Shield Knight', group: 'Variants & Miniboss',
    type: 'fork', variant: 'knight', boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 22,
    attacks: [
      atk('poke', 'Knight Poke', 44, { kind: 'poke', wind: 28, span: 52, reach: 56, parryable: true, armor: false, low: false, dmg: 22, reverse: true }),
      atk('charge', 'Shielded Charge', 56, { kind: 'charge', wind: 38, span: 70, reach: 64, parryable: true, armor: true, low: true, dmg: 25, reverse: false }, { special: true })
    ]
  },
  {
    id: 'fork:inquisitor', name: 'Iron Inquisitor (Miniboss)', group: 'Variants & Miniboss',
    type: 'fork', variant: 'knight', boss: false, phase: 1,
    extra: { miniboss: true, name: 'Iron Inquisitor', offset: 0 },
    x: 2760, y: 232, offset: 0, dmgBase: 26,
    attacks: [
      atk('poke', 'Halberd Poke', 46, { kind: 'poke', wind: 28, span: 52, reach: 56, parryable: true, armor: false, low: false, dmg: 26, reverse: true }),
      atk('charge', 'Inquisitor Charge', 58, { kind: 'charge', wind: 38, span: 70, reach: 64, parryable: true, armor: true, low: true, dmg: 30, reverse: false }, { special: true })
    ]
  },
  {
    id: 'dog:crawler', name: 'Crypt Crawler', group: 'Variants & Miniboss',
    type: 'dog', variant: 'crawler', boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 15,
    attacks: [
      atk('bite', 'Fast Bite', 28, { kind: 'bite', wind: 20, span: 44, reach: 38, parryable: true, armor: false, low: true, dmg: 15 }),
      atk('leap', 'Low Hop Leap', 64, { kind: 'leap', wind: 24, span: 48, reach: 44, parryable: false, armor: false, low: true, dmg: 15, leap: -54, lowHop: true }, { special: true })
    ]
  },
  {
    id: 'torch:cantor', name: 'Choir Cantor', group: 'Variants & Miniboss',
    type: 'torch', variant: 'cantor', boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 15,
    attacks: [
      atk('chant', 'Hymn Chant (Wave + Buff)', 48, { kind: 'chant', wind: 36, span: 66, reach: 180, parryable: true, armor: false, low: false, dmg: 11, reverse: true }, { special: true }),
      atk('sweep', 'Censer Sweep', 34, { kind: 'sweep', wind: 32, span: 58, reach: 42, parryable: true, armor: false, low: false, dmg: 15, reverse: false }),
      atk('blaze', 'Blaze Sweep (Fire)', 36, { kind: 'blaze', wind: 42, span: 72, reach: 44, parryable: true, armor: false, low: true, dmg: 15, reverse: true }, { special: true })
    ]
  },
  {
    id: 'dog:gargoyle', name: 'Stone Gargoyle', group: 'Variants & Miniboss',
    type: 'dog', variant: 'gargoyle', boss: false, phase: 1,
    x: 560, y: 232, offset: 44, dmgBase: 18,
    attacks: [
      atk('dive', 'Aerial Dive', 78, { kind: 'dive', wind: 30, span: 62, reach: 54, parryable: true, armor: false, low: false, dmg: 18, leap: -70 }, { enemyOffset: 44, special: true }),
      atk('bite', 'Grounded Bite', 30, { kind: 'bite', wind: 24, span: 50, reach: 42, parryable: true, armor: false, low: true, dmg: 18 }, { enemyOffset: 0 })
    ]
  },
  {
    id: 'saw:ambusher', name: 'Alley Ambusher', group: 'Variants & Miniboss',
    type: 'saw', variant: 'ambusher', boss: false, phase: 1,
    x: 560, y: 232, offset: 0, dmgBase: 22,
    attacks: [
      atk('combo', 'Ambush 2-Hit Combo', 36, { kind: 'combo', wind: 26, span: 62, reach: 46, parryable: true, armor: false, low: false, dmg: 19, reverse: false }, { special: true }),
      atk('cleave', 'Armored Cleave', 40, { kind: 'cleave', wind: 42, span: 72, reach: 50, parryable: true, armor: true, low: false, dmg: 28, reverse: false })
    ]
  },
  {
    id: 'cleric:p1', name: 'Antlered Cleric (Phase I)', group: 'Bosses',
    type: 'cleric', variant: null, boss: true, phase: 1,
    x: 2360, y: 232, offset: 0, dmgBase: 30,
    attacks: [
      atk('sweep', 'Claw Sweep', 62, { kind: 'sweep', wind: 42, span: 68, reach: 88, parryable: true, armor: false, low: false, dmg: 30, reverse: false }),
      atk('backhand', 'Backhand Claw', 54, { kind: 'backhand', wind: 32, span: 58, reach: 78, parryable: true, armor: false, low: false, dmg: 24, reverse: true }),
      atk('slam', 'Bridge Slam (Wave)', 66, { kind: 'slam', wind: 48, span: 78, reach: 94, parryable: false, armor: true, low: true, dmg: 35, wave: true }, { special: true }),
      atk('leap', 'Crushing Leap (Wave)', 122, { kind: 'leap', wind: 42, span: 72, reach: 88, parryable: false, armor: true, low: false, dmg: 33, leap: -104, wave: true }, { special: true }),
      atk('transform', 'Phase II Transform', 70, { kind: 'transform' }, { transform: true, special: true })
    ]
  },
  {
    id: 'cleric:p2', name: 'Antlered Cleric (Phase II)', group: 'Bosses',
    type: 'cleric', variant: null, boss: true, phase: 2,
    x: 2360, y: 232, offset: 0, dmgBase: 30,
    attacks: [
      atk('sweep', 'Frenzied Sweep', 62, { kind: 'sweep', wind: 32, span: 56, reach: 88, parryable: true, armor: false, low: false, dmg: 30, reverse: false }),
      atk('backhand', 'Quick Backhand', 54, { kind: 'backhand', wind: 26, span: 50, reach: 78, parryable: true, armor: false, low: false, dmg: 24, reverse: true }),
      atk('slam', 'Fury Slam (Wave)', 66, { kind: 'slam', wind: 38, span: 64, reach: 94, parryable: false, armor: true, low: true, dmg: 35, wave: true }),
      atk('leap', 'Fury Leap (Wave)', 122, { kind: 'leap', wind: 34, span: 60, reach: 88, parryable: false, armor: true, low: false, dmg: 33, leap: -104, wave: true }),
      atk('rampage', 'Rampage (2-Hit + Wave)', 64, { kind: 'rampage', wind: 30, span: 74, reach: 92, parryable: true, armor: true, low: false, dmg: 26, secondWave: true }, { special: true }),
      atk('tremor', 'Twin Tremor (Waves)', 68, { kind: 'tremor', wind: 40, span: 72, reach: 94, parryable: false, armor: true, low: true, dmg: 35, twinWave: true }, { special: true }),
      atk('cataclysm', 'Desperation: Cataclysm', 72, { kind: 'tremor', desperation: 'cataclysm', wind: 44, span: 96, reach: 98, parryable: false, armor: true, low: true, dmg: 38, twinWave: true }, { special: true })
    ]
  },
  {
    id: 'valen:p1', name: 'Father Valen (Phase I)', group: 'Bosses',
    type: 'valen', variant: null, boss: true, phase: 1,
    x: 3180, y: 232, offset: 0, dmgBase: 24,
    attacks: [
      atk('combo', 'Axe Combo (Short)', 44, { kind: 'combo', wind: 28, span: 64, reach: 58, parryable: true, armor: false, low: false, dmg: 20, reverse: false }, { enemyExt: false }),
      atk('shot', 'Blunderbuss Spread', 105, { kind: 'shot', wind: 28, span: 54, reach: 240, parryable: false, armor: false, low: false, dmg: 20 }, { enemyExt: false, special: true }),
      atk('spin', 'Extended Spin', 58, { kind: 'spin', wind: 36, span: 66, reach: 76, parryable: true, armor: true, low: false, dmg: 29, reverse: true }, { enemyExt: true, special: true }),
      atk('overhead', 'Extended Overhead', 56, { kind: 'overhead', wind: 40, span: 72, reach: 74, parryable: false, armor: true, low: false, dmg: 31, reverse: false }, { enemyExt: true, special: true }),
      atk('transform', 'Phase II Transform', 66, { kind: 'transform' }, { transform: true, special: true })
    ]
  },
  {
    id: 'valen:p2', name: 'Father Valen (Phase II)', group: 'Bosses',
    type: 'valen', variant: null, boss: true, phase: 2,
    x: 3180, y: 232, offset: 0, dmgBase: 24,
    attacks: [
      atk('rend', 'Beast Rend', 48, { kind: 'rend', wind: 24, span: 50, reach: 68, parryable: true, armor: true, low: false, dmg: 24, reverse: true }),
      atk('flurry', 'Beast 3-Hit Flurry', 48, { kind: 'flurry', wind: 24, span: 62, reach: 66, parryable: true, armor: true, low: false, dmg: 14 }, { special: true }),
      atk('leap', 'Beast Leap (Wave)', 110, { kind: 'leap', wind: 26, span: 52, reach: 68, parryable: false, armor: true, low: false, dmg: 28, leap: -96, wave: true }, { special: true }),
      atk('frenzy', 'Desperation: Frenzy (4-Hit)', 48, { kind: 'flurry', desperation: 'frenzy', wind: 26, span: 82, reach: 70, parryable: true, armor: true, low: false, dmg: 15 }, { special: true })
    ]
  },
  {
    id: 'malakor:p1', name: 'Archbishop Malakor (Phase I)', group: 'Bosses',
    type: 'malakor', variant: null, boss: true, phase: 1,
    x: 4100, y: 232, offset: 0, dmgBase: 28,
    attacks: [
      atk('flail', 'Censer Flail', 60, { kind: 'flail', wind: 36, span: 64, reach: 86, parryable: true, armor: false, low: false, dmg: 28 }),
      atk('lance', 'Staff Lance', 66, { kind: 'lance', wind: 36, span: 66, reach: 92, parryable: false, armor: true, low: false, dmg: 31 }, { special: true }),
      atk('volley', 'Ember Volley', 120, { kind: 'volley', wind: 34, span: 60, reach: 260, parryable: false, armor: false, low: false, dmg: 21 }, { special: true }),
      atk('transform', 'Phase II Transform', 70, { kind: 'transform' }, { transform: true, special: true })
    ]
  },
  {
    id: 'malakor:p2', name: 'Archbishop Malakor (Phase II)', group: 'Bosses',
    type: 'malakor', variant: null, boss: true, phase: 2,
    x: 4100, y: 232, offset: 0, dmgBase: 28,
    attacks: [
      atk('flail', 'Crimson Flail', 60, { kind: 'flail', wind: 30, span: 56, reach: 86, parryable: true, armor: false, low: false, dmg: 28 }),
      atk('lance', 'Staff Lance', 66, { kind: 'lance', wind: 36, span: 66, reach: 92, parryable: false, armor: true, low: false, dmg: 31 }),
      atk('volley', 'Ember Volley', 120, { kind: 'volley', wind: 34, span: 60, reach: 260, parryable: false, armor: false, low: false, dmg: 21 }),
      atk('surge', 'Crimson Surge (Twin Waves)', 62, { kind: 'surge', wind: 38, span: 70, reach: 84, parryable: false, armor: true, low: true, dmg: 34, twinWave: true }, { special: true }),
      atk('dive', 'Seraph Dive', 112, { kind: 'dive', wind: 32, span: 62, reach: 86, parryable: true, armor: true, low: false, dmg: 31, leap: -100 }, { special: true }),
      atk('pillars', 'Crimson Light Pillars (3)', 96, { kind: 'pillars', wind: 36, span: 68, reach: 260, parryable: false, armor: true, low: false, dmg: 32 }, { special: true }),
      atk('choir', 'Desperation: Choir of Ruin', 100, { kind: 'pillars', desperation: 'choir', wind: 38, span: 86, reach: 280, parryable: false, armor: true, low: false, dmg: 34 }, { special: true })
    ]
  }
]

export function getLabActor(id) {
  return LAB_ACTORS.find(a => a.id === id) || LAB_ACTORS[0]
}

export function getLabAttack(actor, attackId) {
  return actor.attacks.find(a => a.id === attackId) || actor.attacks[0]
}

function classifyHeroPhase(h) {
  if (h.act !== 'swing' || !h.attack) return 'none'
  const a = h.attack, f = h.age
  const activeEnd = a.wind + (a.multiHit ? 5 : (a.heavy || h.ext ? 5 : 4))
  if (f < a.wind - 1) return 'windup'
  if (f <= activeEnd) return 'active'
  return 'recovery'
}

export function buildLabSnapshot(lab) {
  const g = lab.game, h = g.h, e = lab.enemy
  const hBox = hunterBox(h)
  const eBox = e && e.hp > 0 ? enemyBox(e) : null
  const heroPhase = classifyHeroPhase(h)
  const hPose = g.motion?.pose || null
  const heroBlade = (h.act === 'swing' && hPose) ? bladeOf(h, hPose) : null

  const enemyVolumesNow = []
  let enemyPhase = 'none'
  let parryWindow = null
  let strikePhases = []
  if (e && e.hp > 0 && e.act === 'swing' && e.attack) {
    const a = e.attack, f = e.age
    strikePhases = enemyStrikePhases(e, a)
    const motion = e.boss ? g.bossMotion : g.enemyMotion
    const mState = motion?.cast?.get(e)
    const ePose = mState?.pose || null
    const minStart = strikePhases.length ? Math.min(...strikePhases.map(p => p.start)) : a.wind
    const maxEnd = strikePhases.length ? Math.max(...strikePhases.map(p => p.end)) : a.wind
    if (f < minStart) enemyPhase = 'windup'
    else if (f <= maxEnd) enemyPhase = 'active'
    else enemyPhase = 'recovery'
    if (a.parryable) {
      const pStart = a.wind - (e.boss && e.phase === 2 ? 13 : 16)
      parryWindow = { start: pStart, end: a.wind, active: g.parry(e) }
    }
    if (ePose) {
      for (const ph of strikePhases) {
        const isActive = f >= ph.start && f <= ph.end
        const isPrime = ph.prime !== null && f >= ph.prime && f < ph.start
        const isRecovery = f > ph.end
        const state = isActive ? 'active' : (isPrime ? 'prime' : (isRecovery ? 'recovery' : 'windup'))
        const vols = enemyVolumes(e, ePose, a, ph)
        for (const v of vols) enemyVolumesNow.push({ ...v, phaseId: ph.id, state, lowSlam: !!ph.lowSlam, dmg: ph.dmg })
      }
    }
  } else if (e && e.act === 'change') {
    enemyPhase = 'transform'
  }

  return {
    clock: g.clock,
    time: g.time,
    freeze: g.freeze,
    distance: e ? round(abs(e.x - h.x)) : 0,
    paused: lab.paused,
    timeScale: lab.timeScale,
    infPlayerHp: lab.infPlayerHp,
    infEnemyHp: lab.infEnemyHp,
    autoRepeat: lab.autoRepeat,
    actor: { id: lab.actor.id, name: lab.actor.name, phase: lab.actor.phase },
    attack: {
      id: lab.attack.id, label: lab.attack.label, kind: lab.attack.spec.kind,
      wind: lab.attack.spec.wind ?? 0, span: lab.attack.spec.span ?? 78,
      parryable: !!lab.attack.spec.parryable, armor: !!lab.attack.spec.armor,
      desperation: lab.attack.spec.desperation || null, transform: !!lab.attack.transform
    },
    hero: {
      x: h.x, y: h.y, offset: h.offset, d: h.d, act: h.act, age: h.age, span: h.span,
      hp: h.hp, maxHp: stats(g.p).health, sp: Math.round(h.sp * 10) / 10, maxSp: stats(g.p).stamina,
      rally: h.rally, ifr: h.ifr, stepIfr: h.stepIfr, counterTime: h.counterTime, flash: h.flash,
      wpn: h.wpn, ext: h.ext, stance: weaponStance(h.wpn, h.ext), phase: heroPhase,
      box: hBox, blade: heroBlade, chargeTicks: h.chargeTicks || 0, crouch: !!h.crouch
    },
    enemy: e ? {
      type: e.type, variant: e.variant, phase: e.phase, boss: e.boss,
      x: e.x, y: e.y, offset: e.offset, d: e.d, act: e.act, age: e.age, span: e.span,
      hp: e.hp, maxHp: e.max, poise: Math.round((e.poise || 0) * 10) / 10, poiseMax: e.poiseMax,
      bleed: round(e.bleed || 0), bleedMax: e.bleedMax, flash: e.flash, ext: !!e.ext,
      phaseState: enemyPhase, parryable: !!e.attack?.parryable,
      parryEligible: g.parry(e), unparryableWarn: g.unparryableWarn(e),
      parryWindow, strikePhases, volumes: enemyVolumesNow, box: eBox
    } : null,
    input: {
      pending: g.pending ? { name: g.pending.name, life: g.pending.life } : null,
      lastQueued: lab.lastQueued,
      lastConsumed: lab.lastConsumed
    },
    projectiles: {
      darts: g.darts.map(a => ({ x: a.x, y: a.y, vx: a.vx, vy: a.vy, player: !!a.playerBullet, bomb: !!a.bomb, holy: !!a.holy })),
      waves: g.waves.map(w => ({ x: w.x, y: w.y, dir: w.dir, player: !!w.playerWave, life: w.life, maxLife: w.maxLife, r: w.playerWave ? 22 : 15 })),
      pillars: g.pillars.map(p => ({ x: p.x, y: p.y, warn: p.warn, active: p.active, r: 18 })),
      fires: g.fires.map(f => ({ x: f.x, y: f.y, life: f.life, enemy: !!f.enemyFire, r: f.enemyFire ? 22 : 41 }))
    },
    recentEvents: lab.recentEvents.slice(-8)
  }
}

export class CombatLab {
  constructor(opts = {}) {
    this.externalNotify = opts.notify || (() => {})
    this.actor = getLabActor(opts.actorId || 'torch')
    this.attack = getLabAttack(this.actor, opts.attackId)
    this.distance = opts.distance ?? this.attack.defaultDist
    this.wpn = opts.wpn ?? 0
    this.ext = !!opts.ext
    this.infPlayerHp = opts.infPlayerHp ?? true
    this.infEnemyHp = opts.infEnemyHp ?? true
    this.paused = !!opts.paused
    this.timeScale = opts.timeScale ?? 1
    this.autoRepeat = opts.autoRepeat ?? false
    this.repeatGap = opts.repeatGap ?? 24
    this.gapTimer = 0
    this.showOverlay = opts.showOverlay ?? true

    this.recentEvents = []
    this.eventLog = []
    this.lastQueued = null
    this.lastConsumed = null
    this.pendingLatencyQueue = null
    this.activeScenario = null

    this._buildGame()
    this.reset(true)
  }

  _buildGame() {
    const p = blank(0, false)
    p.wpn = this.wpn
    p.ext = this.ext
    p.echoes = 0
    // Strictly isolated: persist callback is always a no-op (never touches localStorage).
    this.game = new Hunt(p, e => this._onEvent(e), () => {})
    // Wrap startAction solely to sync hero loadout and record exact input consumption tick & latency without altering behavior.
    const origStart = this.game.startAction.bind(this.game)
    this.game.startAction = (name, axis, yAxis = 0, holdHeavy = false) => {
      const ok = origStart(name, axis, yAxis, holdHeavy)
      this._syncEquipmentFromHero()
      if (ok && this.pendingLatencyQueue && this.pendingLatencyQueue.name === name) {
        this.lastConsumed = {
          name,
          queuedClock: this.pendingLatencyQueue.clock,
          queuedMs: this.pendingLatencyQueue.ms,
          consumedClock: this.game.clock,
          consumedMs: typeof performance !== 'undefined' ? performance.now() : 0,
          latencyTicks: this.game.clock - this.pendingLatencyQueue.clock
        }
        this.pendingLatencyQueue = null
      }
      return ok
    }
    // Wrap hit so infinite enemy HP cushions fatal/phase-threshold overflow during real Hunt.hit(),
    // preserving real stagger, charged-heavy kneel, visceral hurt/recoil, armored resist, and bleed
    // instead of routing through the death branch and snapping dead -> idle.
    const origHit = this.game.hit.bind(this.game)
    this.game.hit = (e, dmg, weight, poise, kind, rallyMult = 0.38, bleedAmt = 0, pierce = false, charged = false) => {
      if (!this.infEnemyHp || !e || e !== this.enemy || e.hp <= 0 || e.act === 'change') {
        return origHit(e, dmg, weight, poise, kind, rallyMult, bleedAmt, pierce, charged)
      }
      const floorHp = this._enemyFloorHp(e)
      const baseHp = max(1, e.hp)
      const bleedHeadroom = e.bleedMax ? max(36, round(e.max * (e.boss ? 0.14 : 0.34))) : 0
      const dmgHeadroom = max(1, round(abs(Number(dmg) || 0) * 24)) + bleedHeadroom + 128
      const minPostHp = (e.boss && this.actor.phase === 1 && !this.attack.transform)
        ? Math.floor(e.max / 2) + 1
        : (e.boss && this.actor.phase === 2 && !this.attack.spec.desperation)
          ? Math.floor(e.max * 0.25) + 1
          : 1
      e.hp = max(baseHp, minPostHp + dmgHeadroom)
      try {
        return origHit(e, dmg, weight, poise, kind, rallyMult, bleedAmt, pierce, charged)
      } finally {
        e.hp = floorHp
      }
    }
    this.game.enemies = []
    this.game.graves = []
    this.game.urns = []
    this.game.props = []
    this.game.pickups = []
    this.game.message = null
    this.game.dialogue = null
  }

  _onEvent(e) {
    const entry = { tick: this.game.time, clock: this.game.clock, ...e }
    this.recentEvents.push(entry)
    if (this.recentEvents.length > 32) this.recentEvents.shift()
    if (this.eventLog) this.eventLog.push(entry)
    this.externalNotify(e)
  }

  _enemyFloorHp(e) {
    return e && e.boss && this.actor.phase === 2 ? round(e.max * 0.45) : (e?.max ?? 0)
  }

  _syncHeroEquipment() {
    const h = this.game.h
    h.wpn = this.wpn
    h.ext = this.ext
    this.game.p.wpn = this.wpn
    this.game.p.ext = this.ext
  }

  _syncEquipmentFromHero() {
    const h = this.game?.h
    if (!h) return
    this.wpn = max(0, min(4, h.wpn | 0))
    this.ext = !!h.ext
    this.game.p.wpn = this.wpn
    this.game.p.ext = this.ext
  }

  setWeapon(wpn, ext = this.ext) {
    this.wpn = max(0, min(4, wpn | 0))
    this.ext = !!ext
    this._syncHeroEquipment()
    this.game.h.comboTime = 0
    this.game.h.hitCombo = 0
    this.game.act(this.game.h, 'idle', 0)
    this.game.motion.update(this.game.h, this.game.time, false)
  }

  selectActor(actorId, attackId = null, resetDist = true) {
    this.actor = getLabActor(actorId)
    this.attack = getLabAttack(this.actor, attackId)
    if (resetDist) this.distance = this.attack.defaultDist
    this.reset(true)
  }

  selectAttack(attackId, trigger = true, resetDist = false) {
    this.attack = getLabAttack(this.actor, attackId)
    if (resetDist) this.distance = this.attack.defaultDist
    this.reset(trigger)
  }

  setDistance(dist) {
    this.distance = max(16, min(220, round(Number(dist) || this.attack.defaultDist)))
    this.reset(false)
  }

  spawnEnemy() {
    const g = this.game, a = this.actor
    const e = g.makeEnemy(a.type, a.x, a.y, a.boss, a.variant, a.extra || null)
    const startOff = this.attack.enemyOffset ?? a.offset ?? 0
    e.offset = startOff
    e.homeOffset = startOff
    e.home = a.x
    e.d = -1
    e.awake = true
    e.delay = 999999
    e.phase = a.phase
    if (a.type === 'valen' && a.phase === 2) e.poiseMax = 200
    if (a.phase === 2 && e.boss) {
      e.hp = round(e.max * 0.45) // below 50% (P2 active), above 25% (no accidental desperation)
    }
    if (this.attack.enemyExt !== null) e.ext = this.attack.enemyExt
    g.enemies = [e]
    this.enemy = e
    return e
  }

  reset(triggerAttack = false) {
    const g = this.game, a = this.actor
    g.darts = []; g.fires = []; g.waves = []; g.pillars = []
    g.pending = null; g.freeze = 0; g.victory = 0; g.message = null; g.dialogue = null
    g.introTicks = 0; g.introBoss = null; g.lightning = 0
    g.p.cleric = false; g.p.valen = false; g.p.malakor = false; g.p.lamp = 0
    g.vials = g.maxVials; g.bullets = 14; g.bloodBullets = 0; g.bombs = 4; g.papers = 4
    this.gapTimer = 0
    this.recentEvents = []
    this.eventLog = []
    this.lastQueued = null
    this.lastConsumed = null
    this.pendingLatencyQueue = null

    const h = g.h, s = stats(g.p)
    h.x = a.x - this.distance
    h.y = a.y
    h.offset = this.attack.heroOffset || 0
    h.vx = 0; h.vy = 0; h.d = 1
    h.crouch = false; h.dropThrough = 0
    h.hp = s.health; h.sp = s.stamina
    h.rally = 0; h.rallyTime = 0
    h.ifr = 0; h.stepIfr = 0; h.flash = 0
    h.combo = 0; h.comboTime = 0; h.hitCombo = 0; h.counterTime = 0; h.wait = 0
    h.chargeTicks = 0; h.chargeChimed = false; h.fireBuff = 0; h.bloodSoak = 0
    h.target = null
    this._syncHeroEquipment()
    g.act(h, 'idle', 0)
    g.motion.update(h, g.time, false)

    const e = this.spawnEnemy()
    g.zone = a.x >= 3575 ? 4 : a.x >= 2790 ? 3 : a.x >= 1980 ? 2 : a.y > 257 ? 1 : 0
    // Prime motion state cleanly so first overlay frame shows true enemy box & pose.
    if (e.boss) g.bossMotion.update(e, g.time, false)
    else g.enemyMotion.update(e, g.time, h, false)

    if (triggerAttack) this.triggerAttack()
  }

  triggerAttack() {
    const g = this.game, e = this.enemy, atkDef = this.attack
    if (!e) return
    e.hp = this.actor.phase === 2 && e.boss ? round(e.max * 0.45) : e.max
    e.d = -1
    e.vx = 0
    e.awake = true
    e.delay = 999999
    e.offset = atkDef.enemyOffset ?? this.actor.offset ?? 0
    if (atkDef.enemyExt !== null) e.ext = atkDef.enemyExt
    if (e.boss) g.bossMotion.cast.delete(e)
    else g.enemyMotion.cast.delete(e)

    if (atkDef.transform) {
      e.phase = 2
      g.act(e, 'change', 78)
      g.lightning = 24
      g.emit('roar', e.x, e.y - 39, 2)
      g.emit('thunder', e.x, e.y - 100)
      if (e.type === 'valen') e.poiseMax = 200
    } else {
      const spec = { ...atkDef.spec, hit: false, hit2: false, hit3: false, hit4: false }
      if (spec.desperation) g.lightning = 22
      g.act(e, 'swing', spec.span, spec)
    }
    if (e.boss) g.bossMotion.update(e, g.time, false)
    else g.enemyMotion.update(e, g.time, g.h, false)
  }

  recordInputQueued(name, ms = (typeof performance !== 'undefined' ? performance.now() : 0)) {
    if (!name) return
    const rec = { name, clock: this.game.clock + 1, ms }
    this.lastQueued = rec
    this.pendingLatencyQueue = rec
  }

  tick(input = { x: 0, y: 0, action: null, holdHeavy: false }) {
    const g = this.game, h = g.h, e = this.enemy
    const maxHp = stats(g.p).health

    // Keep infinite HP armed ONLY against fatal overflow before the tick, never suppressing real hit reactions.
    if (this.infPlayerHp && h.hp <= 1) h.hp = maxHp
    // Keep enemy AI suppressed so scripted single attacks never silently chain into a second random attack.
    if (e) e.delay = 999999
    if (input.action) this.recordInputQueued(input.action)

    g.tick(input)
    this._syncEquipmentFromHero()
    if (e) e.delay = 999999

    // Preserve real hurt/flash/knockback/rally/hitstop/events; only prevent death & Phase 1->2 accidental flip.
    if (this.infPlayerHp) {
      if (h.hp <= 0 || h.act === 'dead') {
        h.hp = maxHp
        g.act(h, 'hurt', 17)
        h.ifr = max(h.ifr, 17)
        if (g.message?.title === 'You Died') g.message = null
        if (g.deaths > 0) g.deaths--
      } else if (h.act === 'idle' && h.hp < maxHp && h.flash === 0 && h.ifr === 0) {
        h.hp = maxHp
      }
    }
    if (this.infEnemyHp && e) {
      const floorHp = this._enemyFloorHp(e)
      if (e.boss && this.actor.phase === 1 && !this.attack.transform && e.phase !== 1) {
        e.phase = 1
        e.hp = e.max
        g.lightning = 0
        if (e.act === 'change') g.act(e, 'idle', 0)
      } else if (e.boss && this.actor.phase === 2 && !this.attack.spec.desperation && e.desperationReady) {
        e.desperationReady = false
      }
      if (e.act !== 'change' && e.act !== 'dead' && e.hp < floorHp) {
        e.hp = floorHp
      }
    }

    if (this.autoRepeat && e && e.act === 'idle' && h.act !== 'execute' && !this.activeScenario) {
      if (++this.gapTimer >= this.repeatGap) {
        this.gapTimer = 0
        this.reset(true)
      }
    } else if (e && e.act !== 'idle') {
      this.gapTimer = 0
    }
  }

  // Deterministic timed scenario runner against the currently selected actor/attack/distance.
  // Preserves the currently equipped weapon/form unless the caller passes explicit opts.wpn/ext
  // or opts.usePreset = true for scenarios that require a specific stance (1H parry / 2H guard).
  runScenario(scenarioId, opts = {}) {
    this._syncEquipmentFromHero()
    const prevInfP = this.infPlayerHp
    const prevInfE = this.infEnemyHp
    const prevAuto = this.autoRepeat
    const prevWpn = this.wpn
    const prevExt = this.ext
    const prevDist = this.distance

    const scenario = LAB_SCENARIOS.find(s => s.id === scenarioId) || LAB_SCENARIOS[0]
    const lead = opts.lead ?? scenario.defaultLead
    if (opts.distance !== undefined) this.distance = opts.distance
    this.infPlayerHp = opts.infPlayerHp ?? true
    this.infEnemyHp = opts.infEnemyHp ?? true
    this.autoRepeat = false

    const requiredStance = scenario.requiredStance || null
    let overrideReason = null
    if (opts.wpn !== undefined || opts.ext !== undefined) {
      if (opts.wpn !== undefined) this.wpn = max(0, min(4, opts.wpn | 0))
      if (opts.ext !== undefined) this.ext = !!opts.ext
      if (this.wpn !== prevWpn || this.ext !== prevExt) overrideReason = 'explicit'
    } else if (opts.usePreset && scenario.preset && requiredStance) {
      const curStance = weaponStance(this.wpn, this.ext).twoHand ? '2H' : '1H'
      if (curStance !== requiredStance) {
        this.wpn = scenario.preset.wpn
        this.ext = !!scenario.preset.ext
        overrideReason = 'preset'
      }
    }
    const loadoutOverridden = this.wpn !== prevWpn || this.ext !== prevExt
    const activeStance = weaponStance(this.wpn, this.ext)
    const actualStance = activeStance.twoHand ? '2H' : '1H'
    const stanceCompatible = !requiredStance || requiredStance === actualStance

    try {
      this.reset(true)
      const g = this.game, h = g.h, e = this.enemy
      const spec = this.attack.spec
      const targetTick = this.attack.transform ? 40 : (spec.wind ?? 30)
      const triggerAt = max(0, targetTick - lead)
      const totalTicks = opts.ticks ?? max(95, (spec.span ?? 78) + 42)
      const startPlayerHp = h.hp
      const startEnemyHp = e.hp

      let damageTaken = 0
      let damageDealt = 0
      let hitTick = null
      let firstActiveTick = null
      let maxFreeze = 0
      let blocked = false
      let deflected = false
      let parried = false
      let armorTrade = false
      let parryEligibleEver = false
      let inputQueuedTick = null
      let inputConsumedTick = null
      let inputFired = false
      const seenEvents = new Set()

      let outcome = 'incompatible'
      if (stanceCompatible) {
        for (let i = 0; i < totalTicks; i++) {
          let x = 0, y = 0, action = null
          if (scenarioId === 'dodge_fwd' && i === triggerAt) { x = 1; action = 'step' }
          else if (scenarioId === 'dodge_back' && i === triggerAt) { x = 0; action = 'step' }
          else if ((scenarioId === 'block' || scenarioId === 'deflect') && i === triggerAt) { action = 'gun' }
          else if (scenarioId === 'jump' && i === triggerAt) { action = 'jump' }
          else if (scenarioId === 'crouch' && i >= triggerAt && i <= targetTick + 26) { y = 1 }
          else if (scenarioId === 'parry' && i === triggerAt) { action = 'gun' }
          else if (scenarioId === 'attack_light' && i === triggerAt) { action = 'light' }
          else if (scenarioId === 'attack_heavy' && i === triggerAt) { action = 'heavy' }

          if (action && !inputFired) { inputQueuedTick = g.clock; inputFired = true }
          const prePending = this.lastConsumed
          if (g.parry(e)) parryEligibleEver = true

          const preLen = this.eventLog.length
          this.tick({ x, y, action, holdHeavy: false })
          if (g.freeze > maxFreeze) maxFreeze = g.freeze

          if (this.lastConsumed && this.lastConsumed !== prePending && inputConsumedTick === null) {
            inputConsumedTick = this.lastConsumed.consumedClock
          }

          if (firstActiveTick === null && e.act === 'swing' && e.attack) {
            const phases = enemyStrikePhases(e, e.attack)
            if (phases.some(ph => e.age >= ph.start && e.age <= ph.end)) firstActiveTick = i
          }

          for (let k = preLen; k < this.eventLog.length; k++) {
            const ev = this.eventLog[k]
            seenEvents.add(ev.type)
            if (ev.type === 'dmg') {
              if (ev.player) {
                damageTaken += ev.n
                if (hitTick === null) hitTick = i
              } else {
                damageDealt += ev.n
              }
            }
            if (ev.type === 'block') blocked = true
            if (ev.type === 'deflect') deflected = true
            if (ev.type === 'parry') parried = true
            if (ev.type === 'armorTrade') armorTrade = true
          }
        }

        outcome = 'whiff'
        if (parried) outcome = 'parried'
        else if (deflected) outcome = 'deflected'
        else if (blocked) outcome = 'blocked'
        else if (armorTrade) outcome = 'armor_trade'
        else if (damageTaken > 0) outcome = 'hit'
        else if (scenarioId === 'dodge_fwd' || scenarioId === 'dodge_back' || scenarioId === 'jump' || scenarioId === 'crouch') outcome = 'clean_evade'
      }

      return {
        actor: this.actor.id,
        attack: this.attack.id,
        scenario: scenarioId,
        lead,
        distance: this.distance,
        wpn: this.wpn,
        ext: this.ext,
        weapon: weaponLabel(this.wpn, this.ext),
        equippedWpn: prevWpn,
        equippedExt: prevExt,
        equippedWeapon: weaponLabel(prevWpn, prevExt),
        loadoutOverridden,
        overrideReason,
        stanceCompatible,
        requiredStance,
        actualStance,
        outcome,
        damageTaken,
        damageDealt,
        hitTick,
        firstActiveTick,
        parryable: !!spec.parryable,
        parryEligibleEver,
        maxFreeze,
        inputQueuedTick,
        inputConsumedTick,
        inputLatencyTicks: (inputQueuedTick !== null && inputConsumedTick !== null) ? (inputConsumedTick - inputQueuedTick) : null,
        enemyEndAct: e.act,
        heroEndAct: h.act,
        events: [...seenEvents],
        startPlayerHp,
        startEnemyHp
      }
    } finally {
      // Restore lab settings
      this.infPlayerHp = prevInfP
      this.infEnemyHp = prevInfE
      this.autoRepeat = prevAuto
      this.wpn = prevWpn
      this.ext = prevExt
      this.distance = prevDist
      this.reset(false)
    }
  }

  snapshot() {
    return buildLabSnapshot(this)
  }
}
