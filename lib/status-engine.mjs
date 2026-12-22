/**
 * Status rotator engine — pure, deterministic helpers shared by the host
 * tools and exercised directly by the package tests.
 *
 * The upstream browser add-on turned a "working…" label into a rotating,
 * phase-aware phrase machine. This module keeps the parts that do not depend
 * on the host DOM: phrase-bank normalisation, weighted sampling, placeholder
 * expansion, gradient rendering and danmaku validation.
 */

export const PHASES = Object.freeze(['thinking', 'running', 'long'])
export const LOCALES = Object.freeze(['zh', 'en'])
export const DANMAKU_MODES = Object.freeze(['scroll', 'top', 'bottom'])

export const RANGES = Object.freeze({
  intervalMs: [1000, 60000],
  typeSpeedMs: [0, 200],
  longAfterMs: [5000, 1800000],
  maxCount: [1, 40],
  opacity: [0.05, 1],
  fontSize: [10, 72],
})

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  locale: 'zh',
  intervalMs: 10000,
  typeSpeedMs: 30,
  longAfterMs: 60000,
  liveTickMs: 1000,
  weightedRandom: true,
  antiRepeat: 3,
  fontWeight: 'inherit',
  gradient: Object.freeze({
    enabled: true,
    direction: 'rtl',
    colors: Object.freeze(['#ff5f6d', '#ffc371', '#ffdd55', '#7dff7d', '#5fd4ff', '#a78bfa', '#ff8adb']),
    speed: 4,
  }),
  title: Object.freeze({ enabled: false, idleTemplate: '💤 AGH 空闲', intervalMs: 8000 }),
  danmaku: Object.freeze({
    enabled: true,
    intervalMs: 2500,
    speedMs: 18000,
    fontSize: 16,
    opacity: 0.3,
    maxCount: 12,
    color: '#ffffff',
    rainbow: true,
    modes: Object.freeze({ scroll: true, top: true, bottom: true }),
  }),
})

const clamp = (value, min, max, fallback) => {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, numeric))
}

const clampRange = (key, value, fallback) => {
  const [min, max] = RANGES[key] || [-Infinity, Infinity]
  return clamp(value, min, max, fallback)
}

/** Validate and clamp a partial settings object without mutating the input. */
export function sanitizeSettings(input = {}) {
  const source = input && typeof input === 'object' ? input : {}
  const gradient = source.gradient && typeof source.gradient === 'object' ? source.gradient : {}
  const danmaku = source.danmaku && typeof source.danmaku === 'object' ? source.danmaku : {}
  const colors = Array.isArray(gradient.colors)
    ? gradient.colors.filter((color) => typeof color === 'string' && /^#[0-9a-f]{3,8}$/i.test(color)).slice(0, 16)
    : []
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_SETTINGS.enabled,
    locale: LOCALES.includes(source.locale) ? source.locale : DEFAULT_SETTINGS.locale,
    intervalMs: clampRange('intervalMs', source.intervalMs, DEFAULT_SETTINGS.intervalMs),
    typeSpeedMs: clampRange('typeSpeedMs', source.typeSpeedMs, DEFAULT_SETTINGS.typeSpeedMs),
    longAfterMs: clampRange('longAfterMs', source.longAfterMs, DEFAULT_SETTINGS.longAfterMs),
    liveTickMs: clampRange('intervalMs', source.liveTickMs, DEFAULT_SETTINGS.liveTickMs),
    weightedRandom: typeof source.weightedRandom === 'boolean' ? source.weightedRandom : true,
    antiRepeat: clamp(source.antiRepeat, 0, 20, DEFAULT_SETTINGS.antiRepeat),
    fontWeight: typeof source.fontWeight === 'string' && source.fontWeight ? source.fontWeight : 'inherit',
    gradient: {
      enabled: typeof gradient.enabled === 'boolean' ? gradient.enabled : true,
      direction: ['ltr', 'rtl'].includes(gradient.direction) ? gradient.direction : 'rtl',
      colors: colors.length > 0 ? colors : [...DEFAULT_SETTINGS.gradient.colors],
      speed: clamp(gradient.speed, 1, 30, DEFAULT_SETTINGS.gradient.speed),
    },
    title: {
      enabled: typeof source.title?.enabled === 'boolean' ? source.title.enabled : false,
      idleTemplate: typeof source.title?.idleTemplate === 'string' ? source.title.idleTemplate : DEFAULT_SETTINGS.title.idleTemplate,
      intervalMs: clampRange('intervalMs', source.title?.intervalMs, DEFAULT_SETTINGS.title.intervalMs),
    },
    danmaku: {
      enabled: typeof danmaku.enabled === 'boolean' ? danmaku.enabled : true,
      intervalMs: clampRange('intervalMs', danmaku.intervalMs, DEFAULT_SETTINGS.danmaku.intervalMs),
      speedMs: clamp(danmaku.speedMs, 2000, 60000, DEFAULT_SETTINGS.danmaku.speedMs),
      fontSize: clampRange('fontSize', danmaku.fontSize, DEFAULT_SETTINGS.danmaku.fontSize),
      opacity: clampRange('opacity', danmaku.opacity, DEFAULT_SETTINGS.danmaku.opacity),
      maxCount: clampRange('maxCount', danmaku.maxCount, DEFAULT_SETTINGS.danmaku.maxCount),
      color: typeof danmaku.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(danmaku.color) ? danmaku.color : '#ffffff',
      rainbow: typeof danmaku.rainbow === 'boolean' ? danmaku.rainbow : true,
      modes: DANMAKU_MODES.reduce((acc, mode) => {
        acc[mode] = typeof danmaku.modes?.[mode] === 'boolean' ? danmaku.modes[mode] : true
        return acc
      }, {}),
    },
  }
}

/** Phase derived from elapsed turn time. */
export function phaseFor(elapsedMs, longAfterMs = DEFAULT_SETTINGS.longAfterMs) {
  const elapsed = Math.max(0, Number(elapsedMs) || 0)
  if (elapsed <= 0) return 'thinking'
  if (elapsed < longAfterMs) return 'running'
  return 'long'
}

/** Flatten the enabled packs into one list per locale/phase. */
export function collectPhrases(bank, { packs = null, locale = 'zh', phase = 'thinking' } = {}) {
  const enabled = new Set(Array.isArray(packs) && packs.length > 0 ? packs : bank?.enabledPacks || [])
  const phrases = []
  for (const pack of bank?.packs || []) {
    if (!enabled.has(pack.id)) continue
    const list = pack?.phrases?.[locale]?.[phase]
    if (Array.isArray(list)) phrases.push(...list)
  }
  return phrases
}

/** Decorate every phrase with its pack id for traceability. */
export function collectEntries(bank, { packs = null, locale = 'zh', phase = 'thinking' } = {}) {
  const enabled = new Set(Array.isArray(packs) && packs.length > 0 ? packs : bank?.enabledPacks || [])
  const entries = []
  for (const pack of bank?.packs || []) {
    if (!enabled.has(pack.id)) continue
    const list = pack?.phrases?.[locale]?.[phase]
    if (!Array.isArray(list)) continue
    for (const text of list) entries.push({ pack: pack.id, text })
  }
  return entries
}

/** Small deterministic PRNG (mulberry32) so previews can be replayed. */
export function createRng(seed = 1) {
  let state = (Number.isFinite(seed) ? seed : 1) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Pick `count` entries without replacement. */
export function sampleEntries(entries, count = 1, seed = 1) {
  const rng = createRng(seed)
  const pool = [...entries]
  const picked = []
  const total = Math.min(Math.max(1, count), pool.length)
  for (let index = 0; index < total; index += 1) {
    const at = Math.floor(rng() * pool.length)
    picked.push(pool.splice(at, 1)[0])
  }
  return picked
}

/** Weighted pick across enabled packs (packs with more phrases are likelier). */
export function weightedPick(entries, seed = 1) {
  if (entries.length === 0) return null
  const rng = createRng(seed)
  const total = entries.reduce((sum, entry) => sum + (entry.weight ?? 1), 0)
  let cursor = rng() * total
  for (const entry of entries) {
    cursor -= entry.weight ?? 1
    if (cursor <= 0) return entry
  }
  return entries[entries.length - 1]
}

/** Expand the documented placeholders. */
export function expandPlaceholders(template, values = {}) {
  if (typeof template !== 'string') return ''
  const table = {
    elapsed: values.elapsed || '',
    phase: values.phase || '',
    phaseLabel: values.phaseLabel || values.phase || '',
    locale: values.locale || '',
    date: values.date || '',
    time: values.time || '',
    count: values.count == null ? '' : String(values.count),
  }
  return template.replace(/\{(\w+)\}/g, (match, key) => (key in table ? table[key] : match))
}

/** Human-readable el/elapsed label used by the upstream clock. */
export function formatElapsed(elapsedMs) {
  const total = Math.max(0, Math.floor((Number(elapsedMs) || 0) / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    return `${hours}h${String(minutes % 60).padStart(2, '0')}m`
  }
  if (minutes > 0) return `${minutes}m${String(seconds).padStart(2, '0')}s`
  return `${seconds}s`
}

/** CSS for the animated rainbow gradient. */
export function gradientCss(settings) {
  const gradient = sanitizeSettings(settings).gradient
  if (!gradient.enabled) return { background: 'none', webkitTextFillColor: 'inherit', animation: 'none' }
  const colors = [...gradient.colors, gradient.colors[0]].join(', ')
  const duration = `${Math.round(100 / gradient.speed)}s`
  return {
    background: `linear-gradient(90deg, ${colors})`,
    backgroundSize: '200% 100%',
    webkitBackgroundClip: 'text',
    backgroundClip: 'text',
    webkitTextFillColor: 'transparent',
    animation: `sr-gradient ${duration} linear infinite ${gradient.direction === 'rtl' ? 'reverse' : 'normal'}`,
  }
}

/** Typewriter frames: one per visible character. */
export function typewriterFrames(text, typeSpeedMs = 30) {
  const chars = Array.from(String(text || ''))
  return chars.map((_, index) => ({ reveal: index + 1, delayMs: Math.max(0, typeSpeedMs) * index }))
}

/** Split a phrase into danmaku-safe chunks (bilibili style). */
export function danmakuChunks(text, maxLength = 40) {
  const chars = Array.from(String(text || '').trim())
  const chunks = []
  for (let index = 0; index < chars.length; index += maxLength) chunks.push(chars.slice(index, index + maxLength).join(''))
  return chunks.filter(Boolean)
}

/** Normalise a danmaku mode token (accepts bilibili numeric modes). */
export function danmakuModeToken(value) {
  const alias = { 1: 'scroll', 4: 'bottom', 5: 'top' }
  if (typeof value === 'number' && alias[value]) return alias[value]
  if (typeof value === 'string') {
    const token = value.trim().toLowerCase()
    if (DANMAKU_MODES.includes(token)) return token
    if (alias[token]) return alias[token]
  }
  return null
}

/** Pack catalogue summary for the settings page and tools. */
export function packSummary(bank, enabled = null) {
  const on = new Set(Array.isArray(enabled) ? enabled : bank?.enabledPacks || [])
  return (bank?.packs || []).map((pack) => {
    const counts = {}
    for (const locale of LOCALES) {
      counts[locale] = {}
      for (const phase of PHASES) {
        counts[locale][phase] = pack?.phrases?.[locale]?.[phase]?.length || 0
      }
    }
    return {
      id: pack.id,
      label: pack.label || { zh: pack.id, en: pack.id },
      enabled: on.has(pack.id),
      counts,
    }
  })
}

/** Count every phrase in the bank. */
export function totalPhrases(bank) {
  let total = 0
  for (const pack of bank?.packs || []) {
    for (const locale of LOCALES) {
      for (const phase of PHASES) total += pack?.phrases?.[locale]?.[phase]?.length || 0
    }
  }
  return total
}

/** Build one preview frame for a phase/locale. */
export function previewFrame(bank, { phase = 'thinking', locale = 'zh', elapsedMs = 0, seed = 1, packs = null, settings = {} } = {}) {
  const clean = sanitizeSettings({ ...settings, locale })
  const entries = collectEntries(bank, { packs, locale, phase })
  const picked = sampleEntries(entries, 1, seed)[0] || { pack: null, text: '' }
  const label = expandPlaceholders(picked.text, {
    elapsed: formatElapsed(elapsedMs),
    phase,
    phaseLabel: phase,
    locale,
    count: entries.length,
  })
  return {
    phase,
    locale,
    pack: picked.pack,
    label,
    style: gradientCss(clean),
    typewriter: { typeSpeedMs: clean.typeSpeedMs, frames: Array.from(label).length },
    danmaku: clean.danmaku.enabled
      ? danmakuChunks(label).map((chunk, index) => ({ text: chunk, mode: DANMAKU_MODES[index % DANMAKU_MODES.length] }))
      : [],
    candidates: entries.length,
  }
}
