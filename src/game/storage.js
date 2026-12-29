import { sanitizeDistricts } from './districts.js'
import { blank, RUNES, ARMORS, MAX_FORGE, key as SAVE_KEY } from './hunt.js'

const GUEST_KEY = 'vesper.guest.id'
const IDB_NAME = 'sanguine-vesper-storage'
const IDB_STORE = 'kv'
const CODE_PREFIX = 'SV1.'

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) | 0))

function fnv1aHex(str) {
 let h = 0x811c9dc5
 for (let i = 0; i < str.length; i++) {
  h ^= str.charCodeAt(i)
  h = Math.imul(h, 0x01000193)
 }
 return (h >>> 0).toString(16).padStart(8, '0')
}

export function makeGuestId() {
 if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
 const bytes = new Uint8Array(16)
 if (typeof globalThis.crypto?.getRandomValues === 'function') globalThis.crypto.getRandomValues(bytes)
 else for (let i = 0; i < 16; i++) bytes[i] = (Math.random() * 256) | 0
 bytes[6] = (bytes[6] & 0x0f) | 0x40
 bytes[8] = (bytes[8] & 0x3f) | 0x80
 const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
 return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function validGuestId(id) {
 return typeof id === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(id)
}

export function sanitizeSave(raw, fallbackGuestId = null) {
 if (!raw || typeof raw !== 'object') return null
 const base = blank(Math.max(0, raw.cycle | 0), false)
 base.guestId = validGuestId(raw.guestId) ? raw.guestId : (validGuestId(fallbackGuestId) ? fallbackGuestId : null)
 base.playTicks = Math.max(0, Math.floor(Number(raw.playTicks) || 0))
 base.deaths = Math.max(0, Math.floor(Number(raw.deaths) || 0))
 base.updatedAt = Math.max(0, Math.floor(Number(raw.updatedAt) || 0))
 base.clearedAt = {
  cleric: Number(raw.clearedAt?.cleric) > 0 ? Math.floor(Number(raw.clearedAt.cleric)) : null,
  valen: Number(raw.clearedAt?.valen) > 0 ? Math.floor(Number(raw.clearedAt.valen)) : null,
  malakor: Number(raw.clearedAt?.malakor) > 0 ? Math.floor(Number(raw.clearedAt.malakor)) : null
 }
 if (raw.bestRush && typeof raw.bestRush === 'object' && ['S+', 'S', 'A', 'B'].includes(raw.bestRush.rank)) {
  base.bestRush = {
   rank: raw.bestRush.rank,
   ticks: Math.max(0, Math.floor(Number(raw.bestRush.ticks) || 0)),
   hits: Math.max(0, Math.floor(Number(raw.bestRush.hits) || 0)),
   parries: Math.max(0, Math.floor(Number(raw.bestRush.parries) || 0)),
   at: Math.max(0, Math.floor(Number(raw.bestRush.at) || 0))
  }
 }
 if (Array.isArray(raw.levels) && raw.levels.length === 4) base.levels = raw.levels.map(v => Math.max(0, v | 0))
 base.echoes = Math.max(0, Number(raw.echoes) | 0)
 base.lever = !!raw.lever
 base.cleric = !!raw.cleric
 base.valen = !!raw.valen
 base.malakor = !!raw.malakor
 base.lamp = clampInt(raw.lamp, 0, 2)
 base.ext = !!raw.ext
 base.wpn = clampInt(raw.wpn, 0, 4)
 base.districts = sanitizeDistricts(raw.districts)
 if (Array.isArray(raw.training)) base.training = raw.training
 if (['return', 'keep'].includes(raw.vow)) base.vow = raw.vow
 if (Array.isArray(raw.armors)) base.armors = Object.keys(ARMORS).filter(id => id === 'hunter' || raw.armors.includes(id))
 if (base.armors.includes(raw.armor)) base.armor = raw.armor
 base.forge = Array.from({ length: 5 }, (_, i) => clampInt(raw.forge?.[i], 0, MAX_FORGE))
 if (raw.kills && typeof raw.kills === 'object') {
  base.kills = Object.fromEntries(Object.entries(raw.kills).map(([id, n]) => [id, Math.max(0, n | 0)]))
 }
 base.musicBox = !!raw.musicBox
 base.npcStep = Math.max(0, raw.npcStep | 0)
 if (Array.isArray(raw.loot)) base.loot = raw.loot.filter(v => typeof v === 'string')
 if (Array.isArray(raw.runes)) base.runes = raw.runes.filter(v => Object.hasOwn(RUNES, v))
 if (Array.isArray(raw.equipped)) base.equipped = raw.equipped.filter(v => base.runes.includes(v)).slice(0, 2)
 if (raw.stain && typeof raw.stain === 'object' && Number.isFinite(raw.stain.x) && Number.isFinite(raw.stain.y) && (raw.stain.amount | 0) > 0) {
  base.stain = { amount: Math.max(0, Number(raw.stain.amount) | 0), x: raw.stain.x, y: raw.stain.y }
 }
 return base
}

export function formatPlayTime(ticks) {
 const totalSec = Math.max(0, Math.floor((Number(ticks) || 0) / 60))
 const h = Math.floor(totalSec / 3600)
 const m = Math.floor((totalSec % 3600) / 60)
 const s = totalSec % 60
 if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
 if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`
 return `${s}s`
}

export function summarizeSave(save) {
 if (!save) return 'Fresh guest session · No hunt recorded yet'
 const bosses = (save.cleric ? 1 : 0) + (save.valen ? 1 : 0) + (save.malakor ? 1 : 0)
 const tag = save.guestId ? `Guest ${save.guestId.slice(0, 6).toUpperCase()}` : 'Guest'
 const parts = [tag, `${formatPlayTime(save.playTicks)} played`, `${bosses}/3 bosses`]
 if (save.deaths > 0) parts.push(`${save.deaths} ${save.deaths === 1 ? 'death' : 'deaths'}`)
 if (save.cycle > 0) parts.push(`NG+${save.cycle}`)
 if (save.bestRush?.rank) parts.push(`Rush ${save.bestRush.rank}`)
 return parts.join(' · ')
}

function toBase64Url(str) {
 const bytes = new TextEncoder().encode(str)
 let bin = ''
 for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
 return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(b64) {
 const pad = b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)
 const bin = atob(pad)
 const bytes = new Uint8Array(bin.length)
 for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
 return new TextDecoder().decode(bytes)
}

export function exportSaveCode(save) {
 const clean = sanitizeSave(save)
 if (!clean) return ''
 const payload = toBase64Url(JSON.stringify(clean))
 return `${CODE_PREFIX}${payload}.${fnv1aHex(payload)}`
}

export function importSaveCode(code, fallbackGuestId = null) {
 if (typeof code !== 'string') return { ok: false, error: 'Empty save code' }
 const trimmed = code.trim()
 if (!trimmed.startsWith(CODE_PREFIX)) return { ok: false, error: 'Unrecognized save code format' }
 const body = trimmed.slice(CODE_PREFIX.length)
 const dot = body.lastIndexOf('.')
 if (dot <= 0) return { ok: false, error: 'Incomplete save code' }
 const payload = body.slice(0, dot)
 const sig = body.slice(dot + 1)
 if (fnv1aHex(payload) !== sig) return { ok: false, error: 'Save code checksum mismatch' }
 try {
  const parsed = JSON.parse(fromBase64Url(payload))
  const clean = sanitizeSave(parsed, fallbackGuestId)
  if (!clean) return { ok: false, error: 'Invalid save contents' }
  return { ok: true, save: clean }
 } catch {
  return { ok: false, error: 'Corrupted save code' }
 }
}

let idbPromise = null
function openIdb() {
 if (idbPromise) return idbPromise
 if (typeof indexedDB === 'undefined') return Promise.resolve(null)
 idbPromise = new Promise(resolve => {
  try {
   const req = indexedDB.open(IDB_NAME, 1)
   req.onupgradeneeded = () => {
    const db = req.result
    if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE)
   }
   req.onsuccess = () => resolve(req.result)
   req.onerror = () => resolve(null)
  } catch {
   resolve(null)
  }
 })
 return idbPromise
}

async function idbGet(id) {
 const db = await openIdb()
 if (!db) return null
 return new Promise(resolve => {
  try {
   const tx = db.transaction(IDB_STORE, 'readonly')
   const req = tx.objectStore(IDB_STORE).get(id)
   req.onsuccess = () => resolve(req.result ?? null)
   req.onerror = () => resolve(null)
  } catch {
   resolve(null)
  }
 })
}

async function idbSet(id, value) {
 const db = await openIdb()
 if (!db) return false
 return new Promise(resolve => {
  try {
   const tx = db.transaction(IDB_STORE, 'readwrite')
   tx.objectStore(IDB_STORE).put(value, id)
   tx.oncomplete = () => resolve(true)
   tx.onerror = () => resolve(false)
  } catch {
   resolve(false)
  }
 })
}

export function createGuestStorage({ disabled = false, store = globalThis.localStorage } = {}) {
 const readRaw = id => {
  if (disabled || !store) return null
  try { return JSON.parse(store.getItem(id)) } catch { return null }
 }
 const writeRaw = (id, data) => {
  if (disabled) return
  try { store?.setItem(id, JSON.stringify(data)) } catch {}
  idbSet(id, data)
 }

 let guestId = null
 let hadExistingGuestId = false
 if (!disabled) {
  const existing = readRaw(GUEST_KEY)
  hadExistingGuestId = validGuestId(existing)
  guestId = hadExistingGuestId ? existing : makeGuestId()
  if (!hadExistingGuestId) {
   try { store?.setItem(GUEST_KEY, JSON.stringify(guestId)) } catch {}
  }
 }

 return {
  get guestId() { return guestId },
  loadJson(id) {
   if (disabled && id === SAVE_KEY) return null
   return readRaw(id)
  },
  saveJson(id, data) {
   writeRaw(id, data)
  },
  loadSave() {
   if (disabled) return null
   return sanitizeSave(readRaw(SAVE_KEY), guestId)
  },
  saveHunt(raw) {
   if (disabled) return null
   const clean = sanitizeSave(raw, guestId)
   if (!clean) return null
   clean.guestId = clean.guestId || guestId
   clean.updatedAt = Date.now()
   writeRaw(SAVE_KEY, clean)
   return clean
  },
  async hydrateFromBackup() {
   if (disabled) return null
   const idFromBackup = await idbGet(GUEST_KEY)
   if (!hadExistingGuestId && validGuestId(idFromBackup)) {
    guestId = idFromBackup
    try { store?.setItem(GUEST_KEY, JSON.stringify(guestId)) } catch {}
   } else if (guestId && idFromBackup !== guestId) {
    idbSet(GUEST_KEY, guestId)
   }
   const cur = sanitizeSave(readRaw(SAVE_KEY), guestId)
   const backed = sanitizeSave(await idbGet(SAVE_KEY), guestId)
   if (!backed) return cur
   if (!cur || (backed.updatedAt || 0) > (cur.updatedAt || 0)) {
    try { store?.setItem(SAVE_KEY, JSON.stringify(backed)) } catch {}
    return backed
   }
   return cur
  }
 }
}
