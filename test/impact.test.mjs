import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { toolDefinitions } from '../lib/tools.js'
import { bookFilePath, mutateMemory, readMemory } from '../lib/store.js'
import { sourceChapterPath, sourceIndexPath, ingestChapter } from '../lib/source.js'
import { readImpact, reviewImpact } from '../lib/impact.js'
import { reviewFile } from '../lib/impact-reviews.js'
import { readPanelSnapshot, readChapterDetail } from '../lib/panel.js'
import { buildTimeline } from '../lib/timeline.js'

const book = '雨夜之约'
const tools = Object.fromEntries(toolDefinitions().map(t => [t.name, t.execute]))
const old = '林昭约定在东门交还铜钱。'
const next = '林昭改在西渡交还铜钱。'
const sourceCardIds = ['c3-v1-1']

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fade-impact-'))
  process.env.DSH_HOME = join(dir, 'home')
  t.after(async () => rm(dir, { recursive: true, force: true }))
  const call = (tool, opts) => tools['memo_' + tool]({ dir, book, ...opts })
  const digest = (chapter, quote, card = {}, more = {}) => call('digest', {
    chapter, text: '入夜，檐下水声不断。' + quote,
    cards: [{ topic: '来信', gist: quote, quote, ...card }], ...more,
  })
  const impact = options => readImpact(dir, book, { chapter: 3, ...options })
  const memory = async () => (await readMemory(dir, book)).memory
  const bytes = () => readFile(bookFilePath(dir, book))
  return { dir, call, digest, impact, memory, bytes }
}

test('rewrite traces a chain, retires planted clues and suspends only evidence-backed dependencies in both briefs', async t => {
  const { dir, call, digest, impact, bytes, memory } = await fixture(t)
  await digest(3, old, {}, { threads: [{ text: '从东门接应', dueChapter: 4 }] })
  await digest(5, '掌柜按老规矩备船。', { sourceCardIds }, {
    threads: [{ text: '掌柜藏起半封信', sourceCardIds, dueChapter: 16 }],
  })
  await digest(6, '暗号是两声夜枭。', { sourceCardIds: ['c5-v1-1'] }, { sheet: { beats: ['掌柜按老规矩备船。'] } })
  await digest(3, next, {}, { replace: true, threads: [{ text: '找西渡船家' }] })
  const before = await bytes()
  const file = sourceChapterPath(dir, book, 5)
  const source = await readFile(file)
  const snapshot = await readPanelSnapshot(dir, book)
  assert.deepEqual(snapshot.rewrites, [{chapter: 3, version: 2}])
  const data = await impact({ expectedRevision: snapshot.revision })
  assert.equal(data.counts.references, 3)
  assert.equal(data.counts.chapters, 2)
  assert.deepEqual(data.rows.map(r => [r.kind, r.reason, r.via, r.paused]), [
    ['memory', 'direct', 'c3-v1-1', true], ['thread', 'direct', 'c3-v1-1', true], ['memory', 'indirect', 'c5-v1-1', true],
  ])
  assert.equal(data.retired[0].text, '从东门接应')
  assert.equal(data.planted[0].text, '找西渡船家')
  assert.equal(data.rows[1].dueChapter, 16)
  assert.deepEqual((await readChapterDetail(dir, book, {chapter: 3})).threads.map(t => t.text), ['找西渡船家'])
  const timeline = buildTimeline(await memory())
  assert.equal(timeline.entries.find(e => e.type === 'replace').version, 2)
  for (const briefVersion of ['v1', 'v2']) {
    const brief = await call('brief', { chapter: 7, briefVersion })
    assert.doesNotMatch(brief.markdown, /东门|半封信|夜枭|老规矩/)
    assert.match(brief.markdown, /西渡/)
  }
  assert.deepEqual(await bytes(), before)
  assert.deepEqual(await readFile(file), source)
  assert.equal((await memory()).cards.find(c => c.id === 'c5-v1-1').superseded, false)
})

test('only current later text, sheets, open threads and matching fact keys count as review candidates', async t => {
  const { dir, digest, impact, call } = await fixture(t)
  await digest(1, old)
  await digest(3, old, { factKey: '林昭.约定' })
  await digest(4, '次日，林昭绕过城南。', { topic: '与林昭同行', layer: 'L0', factKey: '林昭.约定' }, {
    sheet: { openThreads: ['东门交还铜钱一事如何收场'], beats: ['在东门交还铜钱'] },
    threads: [{ text: '东门交还铜钱以后谁来接应' }],
  })
  await digest(5, '他们避开盘查，东门交还铜钱。')
  await digest(6, old)
  await digest(6, next, {}, {replace: true})
  await digest(7, '林昭绕过城门，掌柜留了把伞。')
  await digest(8, '她喊道，东门见！')
  await digest(3, next, { layer: 'L0', factKey: '林昭.约定' }, {replace: true})
  assert.ok((await ingestChapter(dir, book, {chapter: 9, text: '信中写着在东门交还铜钱。'})).ok)
  const data = await impact()
  assert.equal(data.counts.references, 0)
  assert.equal(data.counts.thread, 2)
  assert.equal(data.coverage.cachedOnly, 1)
  assert.deepEqual(data.rows.filter(r => r.kind === 'source').map(r => r.chapter), [5, 9])
  assert.ok(data.rows.some(r => r.reason === 'fact' && r.chapter === 4))
  assert.ok(data.rows.some(r => r.title.includes('剧情') && r.chapter === 4))
  assert.ok(data.rows.every(r => ![1, 3, 6, 7, 8].includes(r.chapter) && !r.paused))
  assert.ok((await impact({ keyword: '东门' })).rows.some(r => r.kind === 'source' && r.chapter === 8))
  assert.match((await call('brief', { chapter: 10 })).markdown, /东门交还铜钱/)
  const hit = data.rows.find(r => r.kind === 'source')
  const slice = await call('source', { chapter: hit.chapter, query: hit.term })
  assert.equal(hit.sha256, slice.sha256)
  assert.equal(slice.stale, false)
})

test('versions remain addressable, changed books reject stale requests and invalid source IDs never write', async t => {
  const { digest, impact, bytes } = await fixture(t)
  await digest(3, old)
  assert.equal((await impact()).code, 'no-rewrite')
  await digest(4, '纸条跟着鸽子飞走。', {sourceCardIds})
  await digest(3, next, {}, {replace: true})
  const {revision} = await impact()
  await digest(3, '林昭决定取消交易。', {}, {replace: true})
  assert.equal((await impact({ expectedRevision: revision })).code, 'revision-conflict')
  assert.equal((await impact({ baseVersion: 3 })).code, 'missing-history')
  assert.equal((await impact({ keyword: '门' })).code, 'bad-keyword')
  const latest = await impact()
  assert.equal(latest.base, 2)
  assert.deepEqual(latest.versions, [2, 1])
  assert.equal(latest.counts.references, 0)
  assert.deepEqual(latest.alsoReferenced, [1])
  assert.equal((await impact({baseVersion: 1})).counts.references, 1)
  const before = await bytes()
  for (const refs of [sourceCardIds, ['c8-v1-1'], ['不存在'], 'c3-v3-1', new Array(13).fill('c3-v3-1')]) {
    await assert.rejects(digest(8, '来人提起一件旧事。', {sourceCardIds: refs}), {code:'bad-card-source'})
  }
  await assert.rejects(digest(2, '来人提起一件旧事。', {}, {threads:[{text:'提前知道',sourceCardIds:['c3-v3-1']}]}),
    {code:'bad-card-source'})
  assert.deepEqual(await bytes(), before)
})

test('stale, absent or unindexed text is skipped, a broken index does not erase structured findings', async t => {
  const { dir, digest, impact } = await fixture(t)
  await digest(3, old)
  await digest(4, '传信人跑进驿馆。', { sourceCardIds })
  await digest(5, old, {}, { source: false })
  await digest(6, old)
  await digest(6, next, {}, {replace: true, source: false})
  await digest(3, next, {}, {replace: true, source: false})
  await writeFile(sourceChapterPath(dir, book, 4), old)
  const data = await impact()
  assert.equal(data.coverage.currentSource, false)
  assert.deepEqual(data.coverage.skipped, [4, 5, 6])
  assert.equal(data.counts.source, 0)
  assert.equal(data.counts.references, 1)
  await writeFile(sourceIndexPath(dir, book), '{')
  const broken = await impact()
  assert.equal(broken.coverage.indexError, true)
  assert.equal(broken.counts.references, 1)
  assert.equal(broken.counts.source, 0)
})

test('a forgotten old card never becomes a matching anchor and a replaced or forgotten dependent is not reported', async t => {
  const { call, digest, impact } = await fixture(t)
  await digest(3, old)
  await digest(4, '送信的早就出发。', {sourceCardIds})
  await digest(5, '船家摇着一艘木船。', {sourceCardIds})
  await digest(6, '孩子偷偷带走信纸。', {sourceCardIds})
  await digest(4, '驿馆开门，伙计出来。', {}, {replace: true})
  await call('forget', { ids:['c5-v1-1'], reason:'删除' })
  await digest(3, next, {}, {replace: true})
  assert.deepEqual((await impact()).rows.map(r => r.chapter), [6])
  await digest(7, '金钗藏于灯盏背后。')
  await call('forget', { ids:['c7-v1-1'], reason:'遗忘' })
  await digest(7, '雨停，山中走出一人。', {}, {replace: true})
  const report = await impact({chapter: 7})
  assert.equal(report.old.length, 0)
  assert.equal(report.coverage.unavailableOld, 1)
  assert.doesNotMatch(JSON.stringify(report), /金钗/)
})

test('existing state operations and summaries link by old card id without the new field', async t => {
  const { dir, digest, impact } = await fixture(t)
  await digest(3, old)
  await digest(5, '林昭收到掌柜的口信。', {}, {
    statePatch: { operations: [{ op: 'learn', entityId: 'e:lin', factKey: 'location', cardId: sourceCardIds[0] }] },
  })
  await mutateMemory(dir, book, memory => {
    memory.summaries = { arc: { summaryId: 'arc', fromChapter: 1, toChapter: 5, cardIds: sourceCardIds } }
  })
  await digest(3, next, {}, { replace: true })
  const data = await impact()
  assert.equal(data.counts.references, 2)
  assert.deepEqual(data.rows.map(r => r.title).sort(), ['人物与世界状态', '摘要 · 第 1–5 章'].sort())
})

test('identical replacement keeps current clues once and does not flag unchanged wording', async t => {
  const { call, digest, impact, memory } = await fixture(t)
  const threads = [{ text: '东门伏兵何在' }]
  await digest(3, old, {}, {threads})
  await digest(5, old)
  await digest(3, old, {}, {threads, replace:true})
  assert.equal((await impact()).rows.length, 0)
  assert.equal((await memory()).threads.filter(t => t.status === 'open').length, 1)
  assert.equal((await call('brief', { chapter: 6 })).markdown.match(/东门伏兵何在/g)?.length, 1)
})

test('short changed values survive noise suppression and a re-digest clears the report', async t => {
  const { digest, impact } = await fixture(t)
  await digest(3, '子时在东门交还铜钱。')
  await digest(5, '少年躲在树后。', {sourceCardIds}, {threads:[{text:'信物还在吗', sourceCardIds}]})
  await digest(6, '掌柜绕到东门等了整夜。')
  await digest(3, '子时在南桥交还铜钱。', {}, {replace:true})
  const before = await impact()
  assert.equal(before.counts.references, 2)
  assert.equal(before.rows.find(r => r.kind === 'source').term, '东门')
  await digest(5, '少年躲在树后。', {sourceCardIds:['c3-v2-1']}, {replace:true})
  await digest(6, '掌柜绕到南桥等了整夜。', {}, {replace:true})
  assert.deepEqual((await impact()).rows, [])
})

test('repeated incidental phrases can be expanded, filtered and paged without losing references', async t => {
  const { digest, impact } = await fixture(t)
  await digest(3, '雨夜的客栈，东门见。')
  for (let n = 4; n <= 11; n++) {
    const cards = Array.from({length: 5}, (_, i) => ({
      topic: '客房' + i, gist: '雨夜的客栈', ...(i === 0 ? {sourceCardIds} : {}),
    }))
    await digest(n, '雨夜的客栈', {}, {cards, source:false})
  }
  await digest(3, '换到西边的码头。', {}, {replace:true})
  const data = await impact()
  assert.equal(data.counts.references, 8)
  assert.equal(data.commonCount, 32)
  assert.equal(data.rows.length, 8)
  const page1 = await impact({includeCommon:true, filter:'memory'})
  const page2 = await impact({includeCommon:true, filter:'memory', offset:page1.page.limit})
  assert.equal(page2.page.total, 40)
  assert.equal(new Set([...page1.rows, ...page2.rows].map(r => r.cardId)).size, 40)
  assert.equal((await impact({keyword:'雨夜的客栈'})).counts.memory, 40)
})

test('pre-upgrade unversioned thread stays visible for review without changing the book', async t => {
  const {dir, digest, impact, bytes} = await fixture(t)
  await digest(3, old)
  await digest(3, next, {}, {replace:true})
  await mutateMemory(dir, book, memory => {
    memory.threads.push({id:'legacy', chapter:3, status:'open', text:'是否还有接应的人'})
  })
  const before = await bytes()
  const report = await impact()
  assert.equal(report.rows[0].reason, 'legacy')
  assert.equal(report.counts.references, 0)
  assert.deepEqual(await bytes(), before)
})

async function reviewFixture(t) {
  const ctx = await fixture(t)
  await ctx.digest(3, old, {}, { threads: [{ text:'码头盯梢' }] })
  await ctx.digest(5, '送信人穿过了人群。', {sourceCardIds}, {
    threads: [{text:'是否能赶上', sourceCardIds}, {text:'渡口是否还开着', sourceCardIds}],
  })
  await ctx.digest(6, '在东门交还铜钱。')
  await ctx.digest(3, next, {}, {replace:true})
  const report = await ctx.impact()
  const mark = (row, state, extra = {}) => reviewImpact(ctx.dir, book, {
    chapter: report.chapter, baseVersion: report.base, expectedRevision: report.revision,
    reviewId: row.reviewId, expectedStamp: row.stamp, state, ...extra,
  })
  return {...ctx, report, mark, file:reviewFile(ctx.dir, book)}
}

test('review decisions persist independently, support undo, and store no draft excerpts', async t => {
  const {report, mark, bytes, file, call, impact} = await reviewFixture(t)
  await assert.rejects(readFile(file), {code:'ENOENT'})
  const before = await bytes()
  const brief = (await call('brief', {chapter:7})).markdown
  const rows = report.rows.filter(r => r.kind === 'thread')
  assert.equal(rows.length, 2)
  assert.notEqual(rows[0].reviewId, rows[1].reviewId)
  const a = await mark(rows[0], 'later', {status:'pending'})
  assert.equal(a.reviews.later, 1)
  assert.equal(a.groups.thread, 1)
  assert.equal(a.change.previous, 'pending')
  const b = await mark(rows[1], 'unaffected')
  assert.equal(b.reviews.unaffected, 1)
  const c = await mark(a.change, 'fixed')
  assert.equal(c.change.previous, 'later')
  assert.equal((await impact({status:'fixed'})).rows[0].reviewId, rows[0].reviewId)
  const undo = await mark(c.change, c.change.previous)
  assert.equal(undo.reviews.fixed, 0)
  assert.equal(undo.reviews.later, 1)
  const cleared = await mark(undo.change, 'pending')
  assert.equal(cleared.reviews.later, 0)
  assert.equal((await mark(rows[0], 'later')).code, 'review-conflict')
  assert.doesNotMatch(await readFile(file, 'utf8'), /铜钱|渡口|送信人|赶上|c3-v1|旧措辞/)
  assert.deepEqual(await bytes(), before)
  assert.equal((await call('brief', {chapter:7})).markdown, brief)
})

test('review invalidates changed targets and comparisons, preserves unrelated chapters and rejects stale writes', async t => {
  const {report, mark, impact, digest, file} = await reviewFixture(t)
  const thread = report.rows.find(r => r.kind === 'thread')
  const source = report.rows.find(r => r.kind === 'source')
  await mark(thread, 'fixed')
  const sourceDecision = await mark(source, 'later')
  await digest(9, '林昭终于回到了家。')
  assert.equal((await impact()).reviews.fixed, 1)
  const saved = await readFile(file)
  assert.equal((await mark(report.rows[0], 'fixed')).code, 'revision-conflict')
  assert.deepEqual(await readFile(file), saved)
  await digest(6, '在东门交还铜钱。', {}, {replace:true})
  const refreshed = await impact()
  assert.equal(refreshed.reviews.fixed, 1)
  assert.equal(refreshed.reviews.later, 0)
  assert.equal((await mark(sourceDecision.change, 'fixed', {expectedRevision:refreshed.revision})).code, 'review-stale')
  await digest(3, '改在南桥交还铜钱。', {}, {replace:true})
  assert.equal((await impact({baseVersion:1})).reviews.fixed, 0)
  assert.equal((await impact({baseVersion:2})).reviews.fixed, 0)
})

test('review rejects stale source bytes, invalid actions, invented item keys and corrupt progress without overwrite', async t => {
  const {dir, report, mark, impact, file} = await reviewFixture(t)
  const source = report.rows.find(r => r.kind === 'source')
  await writeFile(sourceChapterPath(dir, book, source.chapter), '原文独立变化')
  assert.equal((await mark(source, 'fixed')).code, 'review-stale')
  assert.equal((await mark(report.rows[0], 'delete')).code, 'bad-review')
  assert.equal((await mark(report.rows[0], 'fixed', {expectedRevision:null})).code, 'bad-review')
  assert.equal((await mark(report.rows[0], 'fixed', {reviewId:'a'.repeat(64)})).code, 'review-conflict')
  await assert.rejects(readFile(file), {code:'ENOENT'})
  await writeFile(file, '{bad')
  const snapshot = await impact()
  assert.ok(snapshot.reviewError)
  assert.ok(snapshot.rows.length)
  assert.equal((await mark(report.rows[0], 'fixed')).code, 'review-corrupt')
  assert.equal(await readFile(file, 'utf8'), '{bad')
})

test('review concurrent writes merge distinct items, stale operations never clobber one decision', async t => {
  const {report, mark, impact} = await reviewFixture(t)
  const [x, y] = report.rows
  const results = await Promise.all([mark(x, 'fixed'), mark(x, 'later'), mark(y, 'unaffected')])
  assert.equal(results.filter(r => r.ok).length, 2)
  assert.equal(results.filter(r => r.code === 'review-conflict').length, 1)
  const after = await impact()
  assert.equal(after.reviews.unaffected, 1)
  assert.equal(after.reviews.fixed + after.reviews.later, 1)
})

test('review is isolated by book and workspace, and manual search cannot suppress a different passage', async t => {
  const first = await reviewFixture(t)
  const second = await reviewFixture(t)
  const source = first.report.rows.find(r => r.kind === 'source')
  assert.equal((await second.mark(source, 'fixed')).code, 'review-conflict')
  await assert.rejects(readFile(second.file), {code:'ENOENT'})
  assert.equal((await first.mark(source, 'unaffected')).reviews.unaffected, 1)
  assert.equal((await second.impact()).reviews.unaffected, 0)
  const byWord = await first.impact({keyword:'檐下'})
  assert.equal(byWord.reviews.unaffected, 0)
  const sameWord = await first.impact({keyword:source.term})
  assert.equal(sameWord.reviews.unaffected, 1)
  const missing = await readImpact(first.dir, '另一本', {chapter:3})
  assert.equal(missing.code, 'no-book')
})

test('review across independent processes keeps both decisions and rejects a stale revision of the same item', async t => {
  const { report, dir, impact, bytes } = await reviewFixture(t)
  const before = await bytes()
  const run = async (row, state) => {
    const options = {
      chapter: report.chapter, baseVersion: report.base, expectedRevision: report.revision,
      reviewId: row.reviewId, expectedStamp: row.stamp, state,
    }
    const code = `
      import { reviewImpact } from '${new URL('../lib/impact.js', import.meta.url).href}'
      const reply = await reviewImpact(...JSON.parse(process.argv[1]))
      console.log(reply.ok ? 'ok' : reply.code)
    `
    const result = await promisify(execFile)(process.execPath, [
      '--input-type=module', '-e', code, JSON.stringify([dir, book, options]),
    ], { windowsHide: true })
    return result.stdout.trim()
  }
  const [one, two] = report.rows
  const results = await Promise.all([run(one, 'fixed'), run(two, 'later'), run(one, 'unaffected')])
  assert.deepEqual(results.sort(), ['ok', 'ok', 'review-conflict'])
  const fresh = await impact()
  assert.equal(fresh.reviews.later, 1)
  assert.equal(fresh.reviews.fixed + fresh.reviews.unaffected, 1)
  assert.deepEqual(await bytes(), before)
})

test('reviewing the last pending entry on page two returns a full first page and undo restores the entry', async t => {
  const {dir, digest, impact} = await fixture(t)
  await digest(3, old)
  for (let chapter = 4; chapter <= 5; chapter++) {
    const cards = Array.from({length:chapter === 4 ? 20 : 17}, (_, i) => ({topic:'信物' + i, sourceCardIds}))
    await digest(chapter, '信物都被装入盒中。', {}, {cards})
  }
  await digest(3, next, {}, {replace:true})
  const options = {chapter:3, baseVersion:1, status:'pending', filter:'memory', offset:36}
  const page = await impact(options)
  assert.equal(page.rows.length, 1)
  const row = page.rows[0]
  const mark = state => reviewImpact(dir, book, { ...options, reviewId:row.reviewId, expectedRevision:page.revision, ...state })
  const saved = await mark({state:'unaffected', expectedStamp:row.stamp})
  assert.equal(saved.page.offset, 0)
  assert.equal(saved.rows.length, 36)
  assert.equal(saved.groups.memory, 36)
  assert.equal(saved.reviews.unaffected, 1)
  const restored = await mark({state:saved.change.previous, expectedStamp:saved.change.stamp})
  assert.equal(restored.page.offset, 36)
  assert.equal(restored.rows[0].reviewId, row.reviewId)
})

test('review refuses to replace progress if an atomic backup fails', async t => {
  const { mark, report, file, bytes } = await reviewFixture(t)
  const { mkdir } = await import('node:fs/promises')
  const before = await bytes()
  await mark(report.rows[0], 'fixed')
  const saved = await readFile(file)
  await mkdir(file + '.bak')
  const failed = await mark(report.rows[1], 'later')
  assert.equal(failed.code, 'review-write-failed')
  assert.deepEqual(await readFile(file), saved)
  assert.deepEqual(await bytes(), before)
})
