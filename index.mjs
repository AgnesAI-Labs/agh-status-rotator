/* AGH status rotator — host half.
 *
 * Upstream is a web-client phrase machine for the turn-status label: it picks
 * a phase-aware phrase, reveals it typewriter style, paints a rainbow gradient
 * and can emit bilibili-style danmaku over the conversation. This host half
 * keeps the deterministic core (bank, weighted sampling, placeholders,
 * gradient, danmaku chunks) as four read-only tools, and wires the always-on
 * profile status line to the same engine so the rotating label exists even
 * without opening the studio page.
 *
 * Everything here is local: no network, no home-directory writes, no secrets.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  DEFAULT_SETTINGS,
  LOCALES,
  PHASES,
  RANGES,
  collectEntries,
  danmakuChunks,
  formatElapsed,
  gradientCss,
  packSummary,
  previewFrame,
  sampleEntries,
  sanitizeSettings,
  totalPhrases,
} from './lib/status-engine.mjs'

const Kind = Symbol.for('TypeBox.Kind')
const here = dirname(fileURLToPath(import.meta.url))
const bank = JSON.parse(readFileSync(join(here, 'lib', 'bank.json'), 'utf8'))

const str = (options = {}) => ({ [Kind]: 'String', type: 'string', ...options })
const num = (options = {}) => ({ [Kind]: 'Number', type: 'number', ...options })
const bool = (options = {}) => ({ [Kind]: 'Boolean', type: 'boolean', ...options })
const arr = (items, options = {}) => ({ [Kind]: 'Array', type: 'array', items, ...options })
const obj = (properties, required = []) => ({
  [Kind]: 'Object',
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})

const EMPTY = obj({})
const text = (value) => ({ content: [{ type: 'text', text: value }] })
const failure = (value) => ({ content: [{ type: 'text', text: value }], isError: true })

const readOnly = (name, description, parameters, run) => ({
  name,
  description,
  parameters,
  meta: {
    isReadOnly: true,
    isDestructive: false,
    isConcurrencySafe: true,
    isOpenWorld: false,
  },
  async execute(args) {
    try {
      return await run(args && typeof args === 'object' ? args : {})
    } catch (err) {
      return failure(`状态轮播计算失败：${(err && err.message) || err}`)
    }
  },
})

const phaseSchema = str({ enum: [...PHASES], description: '回合阶段：thinking 刚开始、running 进行中、long 超时偏慢。' })
const localeSchema = str({ enum: [...LOCALES], description: '语言：zh（中文）或 en（英文）。' })
const packsSchema = arr(str(), {
  description: '只统计这些词库包；省略时使用随包启用的 10 个包。',
})

export const STATUS_ROTATOR_TOOLS = [
  readOnly(
    'status_rotator_packs',
    '列出随包发布的 14 个状态词库包：id、中英标签、各语言/阶段的词条数量，以及默认是否启用。只读。',
    EMPTY,
    async () => {
      const packs = packSummary(bank)
      return text(JSON.stringify({ totalPhrases: totalPhrases(bank), enabled: bank.enabledPacks, packs }, null, 2))
    },
  ),
  readOnly(
    'status_rotator_phrases',
    '按阶段和语言从启用的词库包里无放回抽取短语，返回短语原文与来源包；seed 相同则结果可复现。只读。',
    obj(
      {
        phase: phaseSchema,
        locale: localeSchema,
        packs: packsSchema,
        count: num({ minimum: 1, maximum: 50, description: '抽取条数，1–50，默认 8。' }),
        seed: num({ description: '随机种子；相同输入与种子得到相同结果。' }),
      },
      [],
    ),
    async (args) => {
      const phase = PHASES.includes(args.phase) ? args.phase : 'thinking'
      const locale = LOCALES.includes(args.locale) ? args.locale : 'zh'
      const count = Math.min(50, Math.max(1, Number(args.count) || 8))
      const entries = collectEntries(bank, { packs: Array.isArray(args.packs) ? args.packs : null, locale, phase })
      if (entries.length === 0) return failure(`没有可用的 ${locale}/${phase} 短语，请检查 packs 或阶段。`)
      const picked = sampleEntries(entries, count, Number(args.seed) || 1)
      return text(JSON.stringify({ phase, locale, available: entries.length, phrases: picked }, null, 2))
    },
  ),
  readOnly(
    'status_rotator_preview',
    '渲染一帧状态文案：阶段/语言/已用时长 → 展开占位符后的文案、渐变样式、打字机字数与弹幕切片。只读。',
    obj(
      {
        phase: phaseSchema,
        locale: localeSchema,
        elapsedMs: num({ minimum: 0, description: '当前回合已用毫秒数，用于 {elapsed} 占位符。' }),
        seed: num({ description: '随机种子，用于复现同一句文案。' }),
        packs: packsSchema,
        intervalMs: num({ minimum: 1000, maximum: 60000, description: '轮换间隔毫秒。' }),
        typeSpeedMs: num({ minimum: 0, maximum: 200, description: '每个字的显现间隔毫秒。' }),
        gradient: bool({ description: '是否输出彩虹渐变样式。' }),
        danmaku: bool({ description: '是否输出弹幕切片。' }),
      },
      [],
    ),
    async (args) => {
      const settings = sanitizeSettings({
        intervalMs: args.intervalMs,
        typeSpeedMs: args.typeSpeedMs,
        gradient: { enabled: args.gradient === false ? false : undefined },
        danmaku: { enabled: args.danmaku === false ? false : undefined },
      })
      const frame = previewFrame(bank, {
        phase: PHASES.includes(args.phase) ? args.phase : 'thinking',
        locale: LOCALES.includes(args.locale) ? args.locale : 'zh',
        elapsedMs: Number(args.elapsedMs) || 0,
        seed: Number(args.seed) || 1,
        packs: Array.isArray(args.packs) ? args.packs : null,
        settings,
      })
      return text(JSON.stringify({ ...frame, elapsedLabel: formatElapsed(args.elapsedMs || 0) }, null, 2))
    },
  ),
  readOnly(
    'status_rotator_settings',
    '返回默认设置、每项数值的合法区间、占位符列表与随包发布的样式表位置，便于在面板外复现同一外观。只读。',
    EMPTY,
    async () => {
      let css = ''
      try {
        css = readFileSync(join(here, 'client', 'index.css'), 'utf8')
      } catch {
        css = ''
      }
      const report = {
        defaults: DEFAULT_SETTINGS,
        ranges: RANGES,
        placeholders: ['{elapsed}', '{phase}', '{phaseLabel}', '{locale}', '{date}', '{time}', '{count}'],
        packs: bank.packs.length,
        enabledPacks: bank.enabledPacks,
        gradientSample: gradientCss(DEFAULT_SETTINGS),
        danmakuSample: danmakuChunks('正在旋转状态文案…'),
        stylesBytes: css.length,
      }
      return text(JSON.stringify(report, null, 2))
    },
  ),
]

/* The profile status line is the AGH equivalent of the upstream turn label:
 * a single rotating phrase, no markup. The host calls the factory whenever it
 * renders the line; the phrase advances with wall-clock time so it keeps
 * moving without a timer of our own. */
const STATUS_POOL = []
for (const phase of PHASES) {
  for (const entry of collectEntries(bank, { locale: 'zh', phase })) STATUS_POOL.push({ phase, text: entry.text })
}

const statusLabel = (now = Date.now()) => {
  if (STATUS_POOL.length === 0) return '状态轮播待命中…'
  const step = Math.floor(now / DEFAULT_SETTINGS.intervalMs)
  const entry = STATUS_POOL[step % STATUS_POOL.length]
  const elapsedMs = now % (DEFAULT_SETTINGS.intervalMs * 6)
  return entry.text
    .replace(/\{elapsed\}/g, formatElapsed(elapsedMs))
    .replace(/\{phase\}/g, entry.phase)
    .replace(/\{phaseLabel\}/g, entry.phase)
}

export function apply(ctx) {
  for (const tool of STATUS_ROTATOR_TOOLS) ctx.tools.register(tool)

  try {
    ctx.slots.register('status.line', () => ({
      text: statusLabel(),
      level: 'info',
    }))
  } catch {
    /* A host without the profile status line keeps the tools and the studio page. */
  }
}

export const name = 'agh-status-rotator'
export const inject = ['tools', 'slots']
export const main = { name, inject, apply }
