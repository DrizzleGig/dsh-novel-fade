import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { emptyMemory } from '../lib/schema.js'
import { buildHealth } from '../lib/health.js'
import { buildChapterDetail, buildPanelSnapshot, readBriefPreview } from '../lib/panel.js'
import { toolDefinitions } from '../lib/tools.js'
import { mutateMemory } from '../lib/store.js'
import { BOOK, chapterFixture, commitFixtureChapter } from '../test-support/twenty.mjs'

function seed(count = 1) {
  const memory = emptyMemory(BOOK)
  for (let chapter = 1; chapter <= count; chapter++) commitFixtureChapter(memory, chapterFixture(chapter))
  return memory
}

test('sidebar health opens a brief for the unwritten chapter and guides missing imports', () => {
  const memory = seed()
  const issues = buildHealth({ memory, chapter: 3, source: { entries: [] } }).issues
  const action = code => issues.find(issue => issue.code === code).action
  assert.equal(action('CURRENT_NO_DIGEST').kind, 'brief')
  assert.equal(action('CURRENT_NO_DIGEST').chapter, 3)
  assert.equal(action('MISSING_CHAPTER').missing, true)
  assert.equal(action('SOURCE_MISSING').kind, 'source')
  assert.equal(action('SOURCE_MISSING').missing, true)
  const empty = buildHealth({ memory: emptyMemory(BOOK), chapter: 1 })
  assert.equal(empty.issues.find(issue => issue.code === 'EMPTY_MEMORY').action.kind, 'brief')
})

test('sidebar health exposes the text, origin and deadline of each overdue thread', () => {
  const memory = seed(9)
  const action = buildHealth({ memory, chapter: 19 }).issues.find(issue => issue.code === 'THREAD_OVERDUE').action
  assert.deepEqual(action.items.map(t => [t.chapter, t.dueChapter]), [[3, 15], [6, 13], [9, 18]])
  assert.match(action.items[0].text, /铜钱/)
})

test('unreadable source index is never reported as missing chapters or a passing check', () => {
  const snapshot = buildPanelSnapshot(seed(), null, {chapter: 2, source: {error: 'index-corrupt', chapters: []}})
  assert.ok(snapshot.health.issues.some(issue => issue.code === 'SOURCE_INDEX_ERROR'))
  assert.ok(!snapshot.health.issues.some(issue => issue.code === 'SOURCE_MISSING'))
  assert.ok(!snapshot.health.passed.some(entry => entry.code === 'SOURCE'))
})

test('sidebar follows the book policy, exposes v2 blockers and preserves custom v1 previews', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'fade-sidebar-'))
  t.after(() => rm(dir, {recursive: true, force: true}))
  const { memory } = await mutateMemory(dir, BOOK, m => commitFixtureChapter(m, chapterFixture(1)), {create: true})
  const snapshot = buildPanelSnapshot(memory, null, {chapter: 2})
  assert.equal(snapshot.briefPolicy, 'v2')
  const preview = budget => readBriefPreview(dir, BOOK, {chapter: 2, budget, briefVersion: snapshot.briefPolicy})
  const actual = await preview(1400)
  const tool = toolDefinitions().find(entry => entry.name === 'memo_brief')
  const expected = await tool.execute({dir, book: BOOK, chapter: 2})
  assert.equal(actual.markdown, expected.markdown)
  assert.equal(actual.ready, expected.ready)
  assert.deepEqual(actual.sources, expected.sources)
  const small = await preview(1000)
  assert.equal(small.ready, false)
  assert.ok(small.blockers.some(item => item.code === 'budget-below-required'))
  delete memory.meta.briefPolicy
  assert.equal(buildPanelSnapshot(memory, null, {chapter: 2}).briefPolicy, 'v1')
  const legacy = await readBriefPreview(dir, BOOK, {chapter: 2, budget: 1700, briefVersion: 'v1'})
  assert.equal(legacy.budget, 1700)
  assert.equal(legacy.markdown, (await tool.execute({dir, book: BOOK, chapter: 2, budget: 1700})).markdown)
})

test('sidebar matches names, aliases and places even when absent from card prose', () => {
  const memory = seed()
  const card = memory.cards[0]
  memory.entities[card.entityIds[0]].aliases = ['小砚']
  memory.places[card.placeId].name = '江心渡口'
  for (const query of ['小砚', '江心渡口']) {
    const snapshot = buildPanelSnapshot(memory, null, { chapter: 2, filters: { query } })
    assert.ok(snapshot.cards.some(row => row.id === card.id))
    if (query === '小砚') assert.equal(snapshot.people[0].name, '沈砚')
  }
})

test('card lookup can reach earlier pages without revealing forgotten or superseded cards', () => {
  const memory = seed(21)
  const [first, forgotten, replaced] = memory.cards
  const lookup = filters => buildPanelSnapshot(memory, null, { chapter: 22, filters }).cards.map(row => row.id)
  assert.ok(!lookup({}).includes(first.id))
  forgotten.forgotten = true
  replaced.superseded = true
  assert.deepEqual(lookup({ cardId: first.id }), [first.id])
  assert.deepEqual(lookup({ cardIds: [first.id, forgotten.id, replaced.id] }), [first.id])
  assert.deepEqual(buildChapterDetail(memory, 1).cards.map(row => row.id), [first.id])
})
