// Author decisions are per-book UI data. Never bump the manuscript revision
// or store excerpts, search text, paths or card text alongside this progress.
import { createHash, randomUUID } from 'node:crypto'
import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { bookDir, withLock, writeJsonAtomic } from './store.js'
import { acquireFileLock } from './file-lock.js'

const states = ['pending', 'later', 'unaffected', 'fixed']
const validId = id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)
const validStamp = stamp => typeof stamp === 'string' && /^[a-f0-9-]{36}$/.test(stamp)
const unavailable = '处理进度文件无法读取。已保留原文件，请检查 impact-reviews.json 或其备份。'
const fail = (code, message) => ({ ok: false, code, message })

export function reviewFile(dir, book) {
  return join(bookDir(dir, book), 'impact-reviews.json')
}

// A stale tab can point to a different workspace with an identical book.
// Bind the client stamp to this location, but keep the stored IDs portable.
function stampFor(file, id, item) {
  return createHash('sha256').update(JSON.stringify([file, id, item?.stamp])).digest('hex')
}

export async function readReviews(dir, book) {
  const file = reviewFile(dir, book)
  const empty = { version: 1, book, items: {} }
  try {
    if (!(await lstat(file)).isFile()) return null
    const data = JSON.parse(await readFile(file, 'utf8'))
    if (data?.version !== 1 || data.book !== book || !data.items || typeof data.items !== 'object'
      || Array.isArray(data.items)) return null
    for (const [id, item] of Object.entries(data.items)) {
      if (!validId(id) || !states.includes(item?.state) || !validStamp(item.stamp)) return null
    }
    return data
  } catch (error) {
    return error.code === 'ENOENT' ? empty : null
  }
}

// Filter before paging. If the last entry of a page moves, land on the last
// nonempty page. Keep totals for the entire comparison separate from filters.
export function reviewPage(report, progress, options, file) {
  const status = states.includes(options.status) ? options.status : 'all'
  const filter = ['memory', 'source', 'thread'].includes(options.filter) ? options.filter : 'all'
  const reviews = { pending: 0, later: 0, unaffected: 0, fixed: 0 }
  const groups = { memory: 0, source: 0, thread: 0, all: 0 }
  const selected = []
  for (const row of report.rows) {
    const item = progress?.items[row.reviewId]
    const state = item?.state ?? 'pending'
    reviews[state]++
    if (status !== 'all' && status !== state) continue
    groups[row.kind]++
    groups.all++
    if (filter === 'all' || filter === row.kind) selected.push(row)
  }
  const limit = 36
  const requested = Number.isSafeInteger(options.offset) && options.offset > 0 ? options.offset : 0
  const offset = Math.min(requested, Math.floor(Math.max(0, selected.length - 1) / limit) * limit)
  const rows = selected.slice(offset, offset + limit).map(row => {
    const decision = progress?.items[row.reviewId]
    return { ...row, state: decision?.state ?? 'pending', stamp: stampFor(file, row.reviewId, decision) }
  })
  return {
    ...report, rows, reviews, groups, reviewError: progress ? null : unavailable,
    page: { status, filter, offset, limit, total: selected.length },
  }
}

export async function saveReview(dir, book, options, scan) {
  const { reviewId, state, expectedStamp, chapter, baseVersion, expectedRevision } = options
  if (!validId(reviewId) || !states.includes(state) || !validId(expectedStamp)
    || ![chapter, baseVersion, expectedRevision].every(Number.isSafeInteger) || chapter < 1 || baseVersion < 1 || expectedRevision < 0) {
    return fail('bad-review', '处理请求不完整，请刷新后重试。')
  }
  const file = reviewFile(dir, book)
  return withLock(file, async () => {
    // Do not create a directory for an absent book. Different hosts serialize
    // the read/compare/write across the same book, not unrelated workspaces.
    const release = await acquireFileLock(bookDir(dir, book), '.impact.lock', () => new Error('正在保存其他处理进度，请稍后重试。'))
    try {
      const progress = await readReviews(dir, book)
      if (!progress) return fail('review-corrupt', unavailable)
      const current = progress.items[reviewId]
      if (expectedStamp !== stampFor(file, reviewId, current)) return fail('review-conflict', '工作区或这条进度已变化，请重新读取。')
      // Only the host can reconstruct the original evidence. Undo can address
      // an entry outside the current filter, but never a superseded finding.
      const report = await scan()
      if (!report.ok) return report
      const row = report.rows.find(r => r.reviewId === reviewId)
      if (!row) return fail('review-stale', '这条依据已变化，请重新检查后再标记。')
      progress.items[reviewId] = { state, stamp: randomUUID() }
      const stamp = stampFor(file, reviewId, progress.items[reviewId])
      try {
        await writeJsonAtomic(file, progress)
      } catch {
        return fail('review-write-failed', '进度写入失败，请检查书库写入权限和可用空间后重新读取。')
      }
      return {
        ...reviewPage(report, progress, options, file),
        change: { reviewId, state, stamp, previous: current?.state ?? 'pending', chapter: row.chapter, title: row.title },
      }
    } finally {
      await release()
    }
  })
}
