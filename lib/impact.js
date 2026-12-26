// Read-only, opt-in comparison. Never search the workspace, manuscript paths,
// cold objects or another book. The only text inputs are cached chapter files.
import { createHash } from 'node:crypto'
import { lstat, readFile } from 'node:fs/promises'
import { currentEvidence } from './memory3d.js'
import { memoryFileHash, readMemory, revisionInfo } from './store.js'
import { readSourceIndex, sourceChapterPath, SOURCE_LIMITS } from './source.js'
import { readReviews, reviewFile, reviewPage, saveReview } from './impact-reviews.js'

const failure = (code, message) => ({ ok: false, code, message })
const changed = () => failure('revision-conflict', '检查期间书稿或记忆已变化，请关闭详情并刷新。')
const compact = value => String(value ?? '').replace(/\s+/gu, '')
const oldFields = card => [card.quote, card.gist, card.cause, card.effect, card.topic]
const excerpt = (text, term = '') => {
  const start = Math.max(0, text.indexOf(term) - 32)
  return (start ? '…' : '') + text.slice(start, start + 116) + (text.length > start + 116 ? '…' : '')
}

export function rewriteChapters(memory) {
  return Object.entries(memory.chapters ?? {})
    .filter(([, record]) => record.digestVersion > 1)
    .map(([number, record]) => ({ chapter: Number(number), version: record.digestVersion, at: record.digestedAt }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)) || a.chapter - b.chapter)
}

// A short name or place is useful only when it was actually replaced between
// corresponding cards, e.g. “约定在东门见” -> “约定在西渡见”.
function replacedPhrase(before, after) {
  if (!before || !after || before === after) return ''
  let start = 0, tail = 0
  const shorter = Math.min(before.length, after.length)
  while (start < shorter && before[start] === after[start]) start++
  while (tail < shorter - start && before.at(-tail - 1) === after.at(-tail - 1)) tail++
  if (start + tail < 3 || start + tail === shorter) return ''
  const removed = before.slice(start, before.length - tail)
  return /^[\p{L}\p{N}]{2,16}$/u.test(removed) ? removed : ''
}

// Text-only matches always require review, even for a full sentence.
function makeMatcher(old, current, source, keyword) {
  const now = [...current.flatMap(oldFields), source].filter(Boolean).map(compact).join('\n')
  const phrases = new Map()
  const changes = new Map()
  const add = (term, id, field = term) => {
    if (term.length >= 4 && !now.includes(term) && !phrases.has(term)) phrases.set(term, { id, field })
  }
  for (const card of old) {
    const pair = current.filter(c => card.factKey ? c.factKey === card.factKey : card.topic && c.topic === card.topic)
    if (pair.length === 1) {
      for (const key of ['quote', 'gist', 'topic']) {
        const removed = replacedPhrase(compact(card[key]), compact(pair[0][key]))
        if (removed && !now.includes(removed)) changes.set(removed, card.id)
      }
    }
    for (const field of oldFields(card)) {
      const text = compact(field)
      if (!text || now.includes(text)) continue
      if (text.length <= 40) add(text, card.id)
      for (const clause of text.match(/[\p{L}\p{N}]{4,}/gu) ?? []) {
        add(clause.slice(0, 40), card.id)
        // Short old-only windows let “东门交铜钱” survive a different sentence.
        for (let i = 0; i + 4 <= clause.length; i++) add(clause.slice(i, i + 4), card.id, clause)
      }
    }
  }
  const terms = [...phrases.keys()].sort((a, b) => b.length - a.length)
  // Literal letter/number windows only. Long phrases are checked independently.
  const windows = terms.filter(t => t.length === 4 && /^[\p{L}\p{N}]+$/u.test(t))
  const fragments = windows.length ? new RegExp(windows.join('|'), 'u') : null
  const full = terms.filter(t => t.length !== 4 || !/^[\p{L}\p{N}]+$/u.test(t))
  const removed = [...changes.keys()].sort((a, b) => b.length - a.length)
  return text => {
    if (!text) return null
    const value = compact(text)
    let term = keyword || removed.find(t => value.includes(t)) || full.find(t => value.includes(t)) || fragments?.exec(value)?.[0]
    if (!term || !value.includes(term)) return null
    const phrase = phrases.get(term)
    const oldId = keyword ? null : changes.get(term) ?? phrase?.id
    if (!keyword && phrase && term.length === 4 && !changes.has(term)) {
      const rest = phrase.field.slice(phrase.field.indexOf(term) + 4)
      for (const ch of rest) {
        if (term.length >= 40 || !value.includes(term + ch)) break
        term += ch
      }
    }
    return { term, oldId, reason: keyword ? 'keyword' : changes.has(term) ? 'changed' : 'wording', text: excerpt(value, term) }
  }
}

// A recurring short backdrop can bury every other hit after a scene is cut.
// Count distinct chapters, not repeats within a long chapter. Never collapse
// a changed value, an explicit link, a fact key or a user-supplied search.
function commonPhrases(rows, chapterCount) {
  const occurrences = new Map()
  for (const row of rows) {
    if (row.reason !== 'wording' || row.term.length >= 8) continue
    if (!occurrences.has(row.term)) occurrences.set(row.term, new Set())
    occurrences.get(row.term).add(row.chapter)
  }
  const minimum = Math.max(6, chapterCount * 0.4)
  return new Set([...occurrences].filter(([, chapters]) => chapters.size >= minimum).map(([term]) => term))
}

async function loadSource(dir, book, entry, record, budget) {
  if (!entry) return null
  const file = sourceChapterPath(dir, book, entry.chapter)
  const expected = record?.receipt?.hash?.replace(/^sha256:/, '')
  if (record && entry.sha256 !== expected) return null
  try {
    const info = await lstat(file)
    if (!info.isFile() || info.size > SOURCE_LIMITS.chapterBytes || info.size > budget.left) return null
    budget.left -= info.size
    const bytes = await readFile(file)
    if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) return null
    return bytes.toString('utf8')
  } catch {
    return null
  }
}

export async function readImpact(dir, book, options = {}) {
  const report = await scanImpact(dir, book, options)
  if (!report.ok) return report
  return reviewPage(report, await readReviews(dir, book), options, reviewFile(dir, book))
}

export async function reviewImpact(dir, book, options = {}) {
  return saveReview(dir, book, options, () => scanImpact(dir, book, options))
}

async function scanImpact(dir, book, options) {
  const { chapter, expectedRevision } = options
  if (!Number.isSafeInteger(chapter) || chapter < 1) return failure('bad-chapter', '请选择重做过的章节。')
  const before = await memoryFileHash(dir, book)
  const { memory } = await readMemory(dir, book)
  if (!memory) return failure('no-book', '这本书还没有记忆。')
  const { revision } = revisionInfo(memory)
  if (expectedRevision != null && revision !== expectedRevision) return changed()
  const record = memory.chapters[chapter]
  const version = record?.digestVersion ?? 1
  if (version <= 1) return failure('no-rewrite', '本章只有一个记忆版本。改稿后需重新沉淀本章。')
  const base = options.baseVersion ?? version - 1
  const previous = record.artifactHistory?.find(h => h.version === base)
  const ids = previous?.cardIds ?? (base === version - 1 ? record.supersededCardIds : null)
  if (!Number.isInteger(base) || base < 1 || base >= version || !Array.isArray(ids)) {
    return failure('missing-history', '没有这版的旧卡记录，请选择其他版本。')
  }
  const keyword = compact(options.keyword)
  if (keyword && (keyword.length < 2 || keyword.length > 40)) return failure('bad-keyword', '旧设定关键词请输入 2 至 40 字。')

  const byId = new Map([...Object.values(memory.archive?.stubs ?? {}), ...memory.cards].map(c => [c.id, c]))
  const old = ids.map(id => byId.get(id)).filter(c => c && !c.forgotten && c.chapter === chapter && (c.digestVersion ?? base) === base)
  const oldIds = new Set(old.map(c => c.id))
  const active = [...currentEvidence(memory).values()]
  const current = active.filter(c => c.chapter === chapter)
  const later = active.filter(c => c.chapter > chapter).sort((a, b) => a.chapter - b.chapter)
  const entries = await readSourceIndex(dir, book).catch(() => ({ error: 'unreadable', chapters: [] }))
  const index = new Map(entries.chapters.map(entry => [entry.chapter, entry]))
  const budget = { left: SOURCE_LIMITS.bookBytes }
  const liveText = await loadSource(dir, book, index.get(chapter), record, budget)
  const threads = memory.threads ?? []
  const retired = threads.filter(t => t.chapter === chapter && t.status === 'superseded' && t.digestVersion === base)
  const clues = threads.filter(t => t.chapter === chapter && t.status === 'open')
  const anchors = [...old, ...retired.map(t => ({ id: t.id, gist: t.text }))]
  const match = makeMatcher(anchors, [...current, ...clues.map(t => ({ gist: t.text }))], liveText, keyword)
  const factKeys = new Map(old.filter(c => c.factKey && !current.some(now => now.factKey === c.factKey
    && oldFields(now).every((s, i) => s === oldFields(c)[i]))).map(c => [c.factKey, c.id]))
  const coverage = {
    currentSource: liveText != null, indexError: !!entries.error, unavailableOld: ids.length - old.filter(c => c.topic).length,
    cachedOnly: 0, checked: 0, skipped: [], cards: later.length, threads: 0,
  }
  const candidates = []
  // Scope a decision to the precise comparison and evidence. Later unrelated
  // chapters, pagination, sorting and the global revision are intentionally absent.
  const scope = [book, chapter, base, previous?.receipt?.hash, version, record.receipt?.hash, index.get(chapter)?.sha256]
  const add = (kind, number, title, hit, extra = {}, identity = title) => {
    if (!hit) return
    const target = memory.chapters[number]
    const key = [scope, kind, number, target?.digestVersion, target?.receipt?.hash, index.get(number)?.sha256,
      identity, hit.via, hit.via ? hit.oldId : null, hit.term]
    const reviewId = createHash('sha256').update(JSON.stringify(key)).digest('hex')
    candidates.push({ kind, chapter: number, title, ...hit, ...extra, reviewId })
  }
  const paths = new Map(old.map(c => [c.id, c.id]))
  const otherVersions = new Map()
  for (const history of record.artifactHistory ?? []) {
    if (history.version === base) continue
    for (const id of history.cardIds) {
      const card = byId.get(id)
      if (card?.chapter === chapter && !card.forgotten) otherVersions.set(id, history.version)
    }
  }
  const alsoReferenced = new Set()
  function reference(refs = []) {
    for (const id of refs) if (otherVersions.has(id)) alsoReferenced.add(otherVersions.get(id))
    const via = refs.find(id => oldIds.has(id)) ?? refs.find(id => paths.has(id))
    if (!via) return null
    return { reason: oldIds.has(via) ? 'direct' : 'indirect', via, oldId: paths.get(via) }
  }

  // Compute on the current chapter DAG, never on superseded or forgotten rows.
  for (const card of later) {
    const dependency = reference(card.sourceCardIds)
    if (dependency) paths.set(card.id, dependency.oldId)
    const ref = dependency ?? reference([card.sourceRef?.authorityRef])
    const fact = factKeys.has(card.factKey) && { reason: 'fact', term: card.factKey, oldId: factKeys.get(card.factKey) }
    const hit = ref || fact || oldFields(card).map(match).find(Boolean)
    if (!hit) continue
    add('memory', card.chapter, card.topic || '已归档的记忆卡', {
      text: excerpt(card.gist || card.quote || ''), ...hit,
    }, { cardId: card.topic ? card.id : null, paused: !!dependency }, ['card', card.id])
  }
  for (const thread of threads) {
    if (thread.status !== 'open' || thread.chapter < chapter) continue
    if (thread.chapter === chapter && thread.digestVersion === version) continue
    coverage.threads++
    const ref = reference(thread.sourceCardIds)
    const hit = ref || match(thread.text) || (thread.chapter === chapter && { reason: 'legacy' })
    if (!hit) continue
    add('thread', thread.chapter, thread.chapter === chapter ? '旧账线索 · 版本未标明' : '未收伏笔', {
      text: thread.text, ...hit,
    }, { dueChapter: thread.dueChapter ?? null, paused: !!ref }, ['clue', thread.id, thread.text, thread.dueChapter])
  }
  for (const summary of Object.values(memory.summaries ?? {})) {
    const hit = reference(summary.cardIds)
    add('memory', summary.toChapter, '摘要 · 第 ' + summary.fromChapter + '–' + summary.toChapter + ' 章', hit, {
      text: summary.summaryId, paused: true,
    }, ['summary', summary.summaryId])
  }

  const chapters = [...new Set([...Object.keys(memory.chapters).map(Number), ...index.keys()])]
    .filter(n => n > chapter).sort((a, b) => a - b)
  for (const n of chapters) {
    const next = memory.chapters[n]
    const patch = next?.statePatch
    if (patch) {
      const hit = reference([...(patch.cardIds ?? []), ...patch.operations.flatMap(op => [op.cardId, op.evidenceRef])])
      const op = hit && patch.operations.find(o => o.cardId === hit.via || o.evidenceRef === hit.via)
      add(op?.op === 'threadChange' ? 'thread' : 'memory', n, op?.op === 'threadChange' ? '伏笔状态' : '人物与世界状态', hit,
        { text: op?.mustPayoff || op?.threadId || op?.entityId || '本章状态更新引用了旧证据' })
    }
    const sheet = next?.sheet
    if (sheet) {
      const clue = sheet.openThreads?.map(match).find(Boolean)
      add('thread', n, '场景单 · 留下的问题', clue)
      const fields = [...(sheet.beats ?? []), ...(sheet.keyLines ?? []), sheet.ending]
      add('memory', n, '场景单 · 剧情与关键句', fields.map(match).find(Boolean))
    }
    const entry = index.get(n)
    const text = await loadSource(dir, book, entry, next, budget)
    if (text == null) {
      coverage.skipped.push(n)
      continue
    }
    coverage.checked++
    if (!next) coverage.cachedOnly++
    add('source', n, next ? '后文原句' : '仅存原文', match(text), { sha256: entry.sha256 })
  }
  const latestIndex = await readSourceIndex(dir, book).catch(() => ({ error: 'unreadable', chapters: [] }))
  if (before !== await memoryFileHash(dir, book) || JSON.stringify(latestIndex) !== JSON.stringify(entries)) return changed()

  const common = commonPhrases(candidates, chapters.length)
  const isCommon = row => row.reason === 'wording' && common.has(row.term)
  const commonCount = candidates.filter(isCommon).length
  const rows = options.includeCommon === true ? candidates : candidates.filter(row => !isCommon(row))
  const rank = { direct: 0, indirect: 1, fact: 2, changed: 3, wording: 4, keyword: 3, legacy: 4 }
  rows.sort((a, b) => rank[a.reason] - rank[b.reason] || a.chapter - b.chapter)
  const counts = { source: 0, thread: 0, memory: 0, references: 0, chapters: new Set(rows.map(r => r.chapter).filter(n => n > chapter)).size }
  for (const row of rows) {
    counts[row.kind]++
    if (rank[row.reason] <= 1) counts.references++
  }
  const cardView = c => ({ id: c.id, topic: c.topic || '已归档', factKey: c.factKey, gist: c.gist || '', quote: c.quote || '' })
  const versions = [...new Set([version - 1, ...(record.artifactHistory ?? []).map(h => h.version)])].sort((a, b) => b - a)
  return {
    ok: true, book, chapter, revision, version, base, versions, keyword, coverage, counts,
    commonCount, commonTerms: [...common].slice(0, 3),
    alsoReferenced: versions.filter(v => alsoReferenced.has(v)),
    old: old.map(cardView), current: current.map(cardView),
    retired: retired.map(t => ({ id: t.id, text: t.text })),
    planted: clues.filter(t => t.digestVersion === version).map(t => ({ id: t.id, text: t.text })),
    rows,
  }
}
