import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { toolDefinitions } from '../lib/tools.js'
import { bookFilePath, mutateMemory, readMemory } from '../lib/store.js'
import { sourceChapterPath, sourceIndexPath, ingestChapter } from '../lib/source.js'
import { readImpact } from '../lib/impact.js'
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
