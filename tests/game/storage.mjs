import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Hunt, blank, ARTS, weaponStance, key as SAVE_KEY } from '../../src/game/hunt.js'
import { Cathedral } from '../../src/audio/audio.js'
import {
 createGuestStorage,
 sanitizeSave,
 exportSaveCode,
 importSaveCode,
 formatPlayTime,
 summarizeSave,
 validGuestId
} from '../../src/game/storage.js'
import { keyLabel } from '../../src/ui/interface.js'

function mockStore() {
 const map = new Map()
 return {
  getItem: k => (map.has(k) ? map.get(k) : null),
  setItem: (k, v) => { map.set(k, String(v)) },
  removeItem: k => { map.delete(k) },
  clear: () => map.clear()
 }
}

test('fresh guest gets an automatic guestId and clean start; returning guest continues', async () => {
 const mem = mockStore()
 const first = createGuestStorage({ store: mem })
 assert.ok(validGuestId(first.guestId), 'generates valid guestId without login')
 assert.equal(first.loadSave(), null, 'fresh browser starts with no save')

 const progress = blank()
 progress.echoes = 1450
 progress.cleric = true
 progress.lamp = 1
 progress.playTicks = 60 * 125
 progress.deaths = 2
 progress.clearedAt.cleric = 1760000000000
 const saved = first.saveHunt(progress)
 assert.equal(saved.guestId, first.guestId)
 assert.ok(saved.updatedAt > 0)

 // Returning visitor on the same browser resumes automatically
 const returning = createGuestStorage({ store: mem })
 assert.equal(returning.guestId, first.guestId, 'reuses same silent guestId')
 const loaded = returning.loadSave()
 assert.ok(loaded, 'returning guest loads previous hunt')
 assert.equal(loaded.echoes, 1450)
 assert.equal(loaded.cleric, true)
 assert.equal(loaded.valen, false)
 assert.equal(loaded.playTicks, 7500)
 assert.equal(loaded.deaths, 2)
 assert.equal(loaded.clearedAt.cleric, 1760000000000)

 // Separate fresh browser starts completely fresh
 const otherGuest = createGuestStorage({ store: mockStore() })
 assert.notEqual(otherGuest.guestId, first.guestId)
 assert.equal(otherGuest.loadSave(), null)
 assert.equal(await otherGuest.hydrateFromBackup(), null)
})

test('Hunt tracks playTicks, persistent deaths, and boss clearedAt timestamps', () => {
 const g = new Hunt(blank(), () => {}, () => {})
 for (let i = 0; i < 30; i++) g.tick({ x: 0, y: 0, action: null, holdHeavy: false })
 assert.equal(g.p.playTicks, 30, 'tracks active playTicks')

 g.onPlayerDeath(null)
 assert.equal(g.p.deaths, 1, 'persists death counter in save state')

 // Defeat Cleric and verify boss clear timestamp
 const cleric = g.enemies.find(e => e.type === 'cleric')
 assert.ok(cleric)
 cleric.hp = 1
 g.hit(cleric, 50, 4, 10, 'melee')
 assert.equal(g.p.cleric, true)
 assert.ok(g.p.clearedAt.cleric > 0, 'records timestamp when boss is first beaten')
})

test('exportSaveCode and importSaveCode round-trip safely and reject tampering', () => {
 const raw = blank()
 raw.guestId = '11111111-2222-4333-8444-555555555555'
 raw.echoes = 3200
 raw.cleric = true
 raw.valen = true
 raw.playTicks = 60 * 3725
 raw.deaths = 4
 raw.clearedAt = { cleric: 1760000001000, valen: 1760000002000, malakor: null }
 raw.bestRush = { rank: 'S', ticks: 9200, hits: 1, parries: 9, at: 1760000003000 }

 const code = exportSaveCode(raw)
 assert.ok(code.startsWith('SV1.'))

 const ok = importSaveCode(code)
 assert.equal(ok.ok, true)
 assert.equal(ok.save.echoes, 3200)
 assert.equal(ok.save.cleric, true)
 assert.equal(ok.save.valen, true)
 assert.equal(ok.save.malakor, false)
 assert.equal(ok.save.playTicks, 60 * 3725)
 assert.equal(ok.save.deaths, 4)
 assert.equal(ok.save.bestRush.rank, 'S')
 assert.equal(formatPlayTime(ok.save.playTicks), '1h 02m')
 assert.match(summarizeSave(ok.save), /2\/3 bosses/)

 // Tampered checksum / invalid codes fail safely
 const tampered = code.slice(0, -1) + (code.endsWith('0') ? '1' : '0')
 assert.equal(importSaveCode(tampered).ok, false)
 assert.equal(importSaveCode('bad-code').ok, false)
 assert.equal(importSaveCode('').ok, false)
 assert.equal(sanitizeSave(null), null)
 assert.ok(SAVE_KEY)
})

test('weapon arts outperform basic heavies in their niche and HUD labels switch for gamepad', () => {
 const g = new Hunt(blank(), () => {}, () => {})
 const h1 = g.weaponProfile(3, false)
 const h2 = g.weaponProfile(3, true)
 const gb2 = g.weaponProfile(1, true)
 assert.ok(ARTS.hammer.power > h1.heavyPow, '1H Church Hammer art exceeds plain heavy power')
 assert.ok(ARTS.hammerExt.power > h2.heavyPow, '2H Church Hammer art exceeds plain heavy power')
 assert.ok(ARTS.reliquary.power > gb2.heavyPow, '2H Reliquary art exceeds plain heavy power')

 assert.equal(keyLabel('KeyJ', 'light', false), 'J')
 assert.equal(keyLabel('KeyJ', 'light', true), 'X')
 assert.equal(keyLabel('KeyU', 'gun', true), 'LB')
 assert.equal(keyLabel('KeyE', 'morph', true), 'RB')
 for (let w = 0; w < 5; w++) {
  for (const ext of [false, true]) {
   const st = weaponStance(w, ext)
   assert.ok(ARTS[st.id]?.name && ARTS[st.id]?.cost > 0, `art defined for weapon ${w} ext=${ext}`)
  }
 }
})

test('Cathedral synthesizes chant and win SFX events cleanly', () => {
 let voices = 0
 const audio = new Cathedral({ sound: true, music: true, sfxVol: 1, musicVol: 1 })
 audio.ctx = { currentTime: 0 }
 audio.tone = () => { voices++ }
 audio.play('chant', 0)
 assert.ok(voices >= 6, 'chant triggers bronze bells and choir voices')
 const beforeWin = voices
 audio.play('win', 0)
 assert.ok(voices - beforeWin >= 12, 'win triggers solemn cathedral resolution chord')
})
