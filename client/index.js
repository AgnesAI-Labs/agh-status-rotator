/* AGH status rotator — browser module.
 *
 * The studio page keeps the whole upstream machine in one place:
 *   · phase-aware phrase sampling across 14 bundled packs (1670 phrases),
 *   · typewriter reveal with the same {elapsed}/{phase}/{locale} placeholders,
 *   · rainbow gradient text, optional title template and idle label,
 *   · bilibili-style danmaku preview (scroll / top / bottom) with opacity and
 *     a per-frame cap,
 *   · appearance controls (font weight, gradient palette, danmaku density).
 *
 * Settings live in client storage (`agh-status-rotator:settings`);
 * `config.publicConfig.settings` is only the first-run seed. Nothing here
 * touches files, the home directory, environment variables or the network.
 */

import React from 'react'
import { BANK } from './bank.js'

const h = React.createElement
const NS = 'status-rotator'
const STORAGE_KEY = 'agh-status-rotator:settings'
const PACKS = BANK.packs || []
const PHASES = ['thinking', 'running', 'long']
const MODES = ['scroll', 'top', 'bottom']

const DEFAULTS = {
  enabled: true,
  locale: 'zh',
  phase: 'thinking',
  intervalMs: 10000,
  typeSpeedMs: 30,
  longAfterMs: 60000,
  fontWeight: 'inherit',
  gradient: true,
  direction: 'rtl',
  colors: ['#ff5f6d', '#ffc371', '#ffdd55', '#7dff7d', '#5fd4ff', '#a78bfa', '#ff8adb'],
  titleEnabled: false,
  danmaku: true,
  danmakuOpacity: 0.3,
  danmakuMax: 12,
  modes: { scroll: true, top: true, bottom: true },
  packs: BANK.enabledPacks ? [...BANK.enabledPacks] : [],
}

const DICT = {
  'zh-CN': {
    'status-rotator.nav': '状态轮播',
    title: '状态轮播工坊',
    intro: '把工作台状态行变成按阶段轮换的梗句机：打字机、彩虹渐变与弹幕。',
    enabled: '启用状态轮播',
    locale: '界面语言',
    phase: '回合阶段',
    thinking: '思考中',
    running: '进行中',
    long: '超时偏慢',
    interval: '轮换间隔',
    typeSpeed: '打字速度',
    elapsed: '已用时长',
    gradient: '彩虹渐变',
    palette: '渐变色板',
    title: '标题模板',
    titleIdle: '空闲文案',
    danmaku: '弹幕',
    opacity: '弹幕不透明度',
    maxCount: '同屏上限',
    modes: '弹幕类型',
    scroll: '滚动',
    top: '顶部',
    bottom: '底部',
    packs: '词库包',
    next: '换一句',
    reset: '恢复默认',
    preview: '实时预览',
    status: '状态行',
    on: '已开启',
    off: '已关闭',
    count: '可用短语',
    seed: '抽一句',
    titlePreview: '回合标题预览',
    fontWeight: '字重',
    subtitle: '14 个词库包 · 1670 条短语 · 纯本地运行',
  },
  en: {
    'status-rotator.nav': 'Status rotator',
    title: 'Status rotator studio',
    intro: 'Turns the workbench status line into a phase-aware phrase machine with typewriter reveal, rainbow gradient and danmaku.',
    enabled: 'Enable status rotation',
    locale: 'Locale',
    phase: 'Turn phase',
    thinking: 'Thinking',
    running: 'Running',
    long: 'Long-running',
    interval: 'Rotation interval',
    typeSpeed: 'Type speed',
    elapsed: 'Elapsed',
    gradient: 'Rainbow gradient',
    palette: 'Gradient palette',
    title: 'Title template',
    titleIdle: 'Idle label',
    danmaku: 'Danmaku',
    opacity: 'Danmaku opacity',
    maxCount: 'On-screen cap',
    modes: 'Danmaku modes',
    scroll: 'Scroll',
    top: 'Top',
    bottom: 'Bottom',
    packs: 'Phrase packs',
    next: 'Next phrase',
    reset: 'Reset defaults',
    preview: 'Live preview',
    status: 'Status line',
    on: 'on',
    off: 'off',
    count: 'Phrases available',
    seed: 'Sample',
    titlePreview: 'Turn title preview',
    fontWeight: 'Font weight',
    subtitle: '14 packs · 1670 phrases · fully local',
  },
}

const clamp = (value, min, max, fallback) => {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(max, Math.max(min, numeric))
}

function loadSettings(seed) {
  const base = { ...DEFAULTS, ...(seed || {}) }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return base
    const stored = JSON.parse(raw)
    return { ...base, ...stored, modes: { ...base.modes, ...(stored.modes || {}) }, packs: Array.isArray(stored.packs) ? stored.packs : base.packs }
  } catch {
    return base
  }
}

function persist(settings) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    /* storage disabled: the page keeps working for this visit */
  }
}

function rng(seed) {
  let state = (Number(seed) || 1) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function collectPhrases(locale, phase, packs) {
  const enabled = new Set(packs)
  const list = []
  for (const pack of PACKS) {
    if (!enabled.has(pack.id)) continue
    const phrases = pack && pack.phrases && pack.phrases[locale] && pack.phrases[locale][phase]
    if (Array.isArray(phrases)) for (const text of phrases) list.push({ pack: pack.id, text })
  }
  return list
}

function pick(list, count, seed) {
  const random = rng(seed)
  const pool = [...list]
  const out = []
  const total = Math.min(count, pool.length)
  for (let index = 0; index < total; index += 1) {
    const at = Math.floor(random() * pool.length)
    out.push(pool.splice(at, 1)[0])
  }
  return out
}

function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}m`
  if (minutes > 0) return `${minutes}m${String(seconds).padStart(2, '0')}s`
  return `${seconds}s`
}

function fill(template, values) {
  return String(template || '').replace(/\{(\w+)\}/g, (match, key) => (key in values ? values[key] : match))
}

function gradientStyle(enabled, colors, direction) {
  if (!enabled) return {}
  const palette = [...colors, colors[0]].join(', ')
  return {
    backgroundImage: `linear-gradient(90deg, ${palette})`,
    backgroundSize: '200% 100%',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    WebkitTextFillColor: 'transparent',
    animation: `sr-gradient 25s linear infinite ${direction === 'rtl' ? 'reverse' : 'normal'}`,
  }
}

function chunk(text, size) {
  const chars = Array.from(String(text || ''))
  const out = []
  for (let index = 0; index < chars.length; index += size) out.push(chars.slice(index, index + size).join(''))
  return out.filter(Boolean)
}

function StatusStudio({ ctx, seed }) {
  const locale = (ctx && ctx.locale && ctx.locale.locale) || 'zh-CN'
  const dict = DICT[locale] || DICT['zh-CN']
  const t = React.useCallback((key) => dict[key] || key, [dict])
  const [settings, setSettings] = React.useState(() => loadSettings(seed))
  const [startedAt] = React.useState(() => Date.now())
  const [now, setNow] = React.useState(() => Date.now())
  const [counter, setCounter] = React.useState(0)
  const [reveal, setReveal] = React.useState(0)

  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  React.useEffect(() => {
    persist(settings)
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-status-rotator', settings.enabled ? '1' : '0')
    }
  }, [settings])

  const update = (patch) => setSettings((current) => ({ ...current, ...patch }))
  const toggleMode = (mode) => setSettings((current) => ({ ...current, modes: { ...current.modes, [mode]: !current.modes[mode] } }))
  const togglePack = (id) =>
    setSettings((current) => ({
      ...current,
      packs: current.packs.includes(id) ? current.packs.filter((pack) => pack !== id) : [...current.packs, id],
    }))

  const elapsed = Math.max(0, now - startedAt)
  const phrases = React.useMemo(
    () => collectPhrases(settings.locale, settings.phase, settings.packs),
    [settings.locale, settings.phase, settings.packs],
  )
  const frame = React.useMemo(
    () => pick(phrases, 1, 1 + counter + phrases.length)[0] || { pack: null, text: '等待词库…' },
    [phrases, counter],
  )
  const label = fill(frame.text, {
    elapsed: formatElapsed(elapsed),
    phase: settings.phase,
    phaseLabel: t(settings.phase),
    locale: settings.locale,
    count: String(phrases.length),
  })

  React.useEffect(() => {
    setReveal(0)
    if (settings.typeSpeedMs <= 0) {
      setReveal(Array.from(label).length)
      return undefined
    }
    const timer = window.setInterval(() => {
      setReveal((current) => {
        if (current >= Array.from(label).length) {
          window.clearInterval(timer)
          return current
        }
        return current + 1
      })
    }, Math.max(8, settings.typeSpeedMs))
    return () => window.clearInterval(timer)
  }, [label, settings.typeSpeedMs])

  React.useEffect(() => {
    if (!settings.enabled) return undefined
    const timer = window.setInterval(() => setCounter((value) => value + 1), Math.max(1000, settings.intervalMs))
    return () => window.clearInterval(timer)
  }, [settings.enabled, settings.intervalMs])

  const visible = Array.from(label).slice(0, reveal).join('')
  const style = gradientStyle(settings.gradient, settings.colors, settings.direction)
  const danmakuChunks = settings.danmaku ? chunk(label, 18).slice(0, Math.min(settings.danmakuMax, 4)) : []
  const enabledModes = MODES.filter((mode) => settings.modes[mode])
  const titleText = fill(settings.titleEnabled ? '⏳ {phaseLabel} {elapsed}' : '💤 状态轮播待命', {
    phase: settings.phase,
    phaseLabel: t(settings.phase),
    elapsed: formatElapsed(elapsed),
  })

  const row = (labelText, control, hint) =>
    h(
      'label',
      { className: 'sr-field' },
      h('span', { className: 'sr-field-label' }, labelText),
      control,
      hint ? h('small', { className: 'sr-hint' }, hint) : null,
    )

  const checkbox = (text, checked, onChange) =>
    h(
      'label',
      { className: 'sr-check' },
      h('input', { type: 'checkbox', checked, onChange: (event) => onChange(event.target.checked) }),
      h('span', null, text),
    )

  return h(
    'div',
    { className: 'sr-page' },
    h(
      'header',
      { className: 'sr-head' },
      h('div', null, h('h1', null, t('title')), h('p', { className: 'sr-intro' }, t('intro'))),
      h('span', { className: `sr-badge${settings.enabled ? ' is-on' : ''}` }, settings.enabled ? t('on') : t('off')),
    ),
    h(
      'section',
      { className: 'sr-preview', 'aria-label': t('preview') },
      h('div', { className: 'sr-preview-head' }, h('span', null, t('preview')), h('span', { className: 'sr-pack' }, frame.pack || '—')),
      h('div', { className: 'sr-stage' }, h('span', { className: 'sr-label', style }, visible || '\u00a0'), h('span', { className: 'sr-caret' }, '▍')),
      settings.danmaku && enabledModes.length > 0
        ? h(
            'div',
            { className: 'sr-danmaku', style: { opacity: settings.danmakuOpacity } },
            danmakuChunks.map((text, index) =>
              h(
                'span',
                {
                  key: `${counter}-${index}`,
                  className: `sr-danmaku-item sr-danmaku-${enabledModes[index % enabledModes.length]}`,
                  style: { animationDuration: `${10 + index * 3}s` },
                },
                text,
              ),
            ),
          )
        : null,
      h(
        'div',
        { className: 'sr-meta' },
        h('span', null, `${t('elapsed')}: ${formatElapsed(elapsed)}`),
        h('span', null, `${t('count')}: ${phrases.length}`),
        h('span', null, `${t('titlePreview')}: ${titleText}`),
      ),
    ),
    h(
      'section',
      { className: 'sr-controls' },
      h(
        'div',
        { className: 'sr-group' },
        h('h2', null, t('status')),
        checkbox(t('enabled'), settings.enabled, (value) => update({ enabled: value })),
        row(
          t('locale'),
          h(
            'select',
            { value: settings.locale, onChange: (event) => update({ locale: event.target.value }) },
            h('option', { value: 'zh' }, '中文'),
            h('option', { value: 'en' }, 'English'),
          ),
        ),
        row(
          t('phase'),
          h(
            'select',
            { value: settings.phase, onChange: (event) => update({ phase: event.target.value }) },
            PHASES.map((phase) => h('option', { key: phase, value: phase }, t(phase))),
          ),
        ),
        row(
          t('interval'),
          h('input', {
            type: 'range',
            min: 1000,
            max: 60000,
            step: 500,
            value: settings.intervalMs,
            onChange: (event) => update({ intervalMs: clamp(event.target.value, 1000, 60000, DEFAULTS.intervalMs) }),
          }),
          `${Math.round(settings.intervalMs / 100) / 10}s`,
        ),
        row(
          t('typeSpeed'),
          h('input', {
            type: 'range',
            min: 0,
            max: 120,
            step: 5,
            value: settings.typeSpeedMs,
            onChange: (event) => update({ typeSpeedMs: clamp(event.target.value, 0, 200, DEFAULTS.typeSpeedMs) }),
          }),
          `${settings.typeSpeedMs}ms`,
        ),
        row(
          t('fontWeight'),
          h(
            'select',
            { value: settings.fontWeight, onChange: (event) => update({ fontWeight: event.target.value }) },
            ['inherit', '400', '500', '600', '700', '800'].map((weight) => h('option', { key: weight, value: weight }, weight)),
          ),
        ),
      ),
      h(
        'div',
        { className: 'sr-group' },
        h('h2', null, t('gradient')),
        checkbox(t('gradient'), settings.gradient, (value) => update({ gradient: value })),
        h(
          'div',
          { className: 'sr-palette' },
          settings.colors.map((color, index) =>
            h('input', {
              key: index,
              type: 'color',
              value: color,
              'aria-label': `${t('palette')} ${index + 1}`,
              onChange: (event) => {
                const colors = [...settings.colors]
                colors[index] = event.target.value
                update({ colors })
              },
            }),
          ),
        ),
        row(
          t('title'),
          h(
            'select',
            { value: settings.titleEnabled ? 'on' : 'off', onChange: (event) => update({ titleEnabled: event.target.value === 'on' }) },
            h('option', { value: 'off' }, 'off'),
            h('option', { value: 'on' }, '⏳ {phaseLabel} {elapsed}'),
          ),
        ),
      ),
      h(
        'div',
        { className: 'sr-group' },
        h('h2', null, t('danmaku')),
        checkbox(t('danmaku'), settings.danmaku, (value) => update({ danmaku: value })),
        row(
          t('opacity'),
          h('input', {
            type: 'range',
            min: 5,
            max: 100,
            value: Math.round(settings.danmakuOpacity * 100),
            onChange: (event) => update({ danmakuOpacity: clamp(Number(event.target.value) / 100, 0.05, 1, DEFAULTS.danmakuOpacity) }),
          }),
          `${Math.round(settings.danmakuOpacity * 100)}%`,
        ),
        row(
          t('maxCount'),
          h('input', {
            type: 'number',
            min: 1,
            max: 40,
            value: settings.danmakuMax,
            onChange: (event) => update({ danmakuMax: clamp(event.target.value, 1, 40, DEFAULTS.danmakuMax) }),
          }),
        ),
        h('div', { className: 'sr-modes' }, MODES.map((mode) => checkbox(t(mode), settings.modes[mode], () => toggleMode(mode)))),
      ),
      h(
        'div',
        { className: 'sr-group sr-packs' },
        h('h2', null, `${t('packs')} (${settings.packs.length}/${PACKS.length})`),
        PACKS.map((pack) =>
          checkbox(
            `${pack.label ? pack.label[settings.locale] || pack.label.en || pack.id : pack.id}`,
            settings.packs.includes(pack.id),
            () => togglePack(pack.id),
          ),
        ),
      ),
    ),
    h(
      'footer',
      { className: 'sr-foot' },
      h('button', { type: 'button', className: 'sr-button', onClick: () => setCounter((value) => value + 1) }, t('next')),
      h('button', { type: 'button', className: 'sr-button is-ghost', onClick: () => setSettings({ ...DEFAULTS }) }, t('reset')),
      h('span', { className: 'sr-hint' }, t('subtitle')),
    ),
  )
}

/** Client plugin body: locale dictionaries plus the declared home entry page. */
export function apply(ctx, config) {
  const seed = (config && config.publicConfig && config.publicConfig.settings) || {}
  let disposeLocale = () => {}
  if (ctx && ctx.locale && typeof ctx.locale.register === 'function') {
    disposeLocale = ctx.locale.register(NS, DICT) || (() => {})
  }

  let disposeEntry = () => {}
  if (ctx && ctx.homeEntries && typeof ctx.homeEntries.register === 'function') {
    const Page = () => h(StatusStudio, { ctx, seed })
    disposeEntry =
      ctx.homeEntries.register({
        id: 'status-rotator',
        placement: 'primary',
        icon: 'sparkles',
        titleKey: 'status-rotator.nav',
        order: 64,
        component: Page,
      }) || (() => {})
  }

  return () => {
    disposeEntry()
    disposeLocale()
  }
}

export const inject = ['slots', 'locale']
