import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { apply } from '../index.js'
import { toolDefinitions } from '../lib/tools.js'
import { readMemory, memoryFileHash } from '../lib/store.js'

const book = '重写测试'
const tools = Object.fromEntries(toolDefinitions().map(({ name, execute }) => [name, execute]))

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fade-rewrite-'))
  process.env.DSH_HOME = join(dir, 'home')
  t.after(() => rm(dir, { recursive: true, force: true }))
  const call = (name, args) => tools['memo_' + name]({ dir, book, ...args })
  const memory = async () => (await readMemory(dir, book)).memory
  const hash = () => memoryFileHash(dir, book)
  return { dir, call, memory, hash }
}

function chapter(n, place, options = {}) {
  const quote = '林昭走过' + place + '。'
  return {
    chapter: n, text: '天快黑了。' + quote, source: false,
    cards: [{ topic: place, gist: quote, quote, layer: 'L2' }],
    sheet: { scene: { location: place }, beats: [quote], ending: quote },
    ...options,
  }
}

test('forget binds a query to the exact preview page and refuses stale or missing confirmation', async (t) => {
  const { call, hash } = await workspace(t)
  const d = chapter(1, '青桥')
  d.cards = Array.from({ length: 21 }, (_, n) => ({ ...d.cards[0], topic: '青桥' + n }))
  await call('digest', d)
  const query = { query: '青桥', reason: '精简' }
  const preview = await call('forget', query)
  assert.equal(preview.count, 20)
  assert.equal(preview.remaining, 1)
  const confirm = { ...query, confirm: true, proposalHash: preview.proposalHash }
  const before = await hash()
  await assert.rejects(call('forget', { ...query, confirm: true }), { code: 'proposal-hash-mismatch' })
  await assert.rejects(call('forget', { ...confirm, query: '青' }), { code: 'proposal-hash-mismatch' })
  assert.equal(await hash(), before)
  await call('digest', chapter(2, '白桥'))
  const updated = await hash()
  await assert.rejects(call('forget', confirm), { code: 'proposal-hash-mismatch' })
  assert.equal(await hash(), updated)
  const fresh = await call('forget', query)
  const result = await call('forget', { ...confirm, proposalHash: fresh.proposalHash })
  assert.deepEqual(result.forgotten, fresh.candidates.map((item) => item.id))
  assert.deepEqual((await call('forget', query)).candidates.map((item) => item.id), ['c1-v1-21'])
  await assert.rejects(call('forget', { ...confirm, proposalHash: fresh.proposalHash }), { code: 'proposal-hash-mismatch' })
})

test('explicit confirm:false by id never writes and query never targets superseded versions', async (t) => {
  const { call, hash } = await workspace(t)
  await call('digest', chapter(1, '青桥'))
  await call('digest', chapter(1, '青桥', { replace: true }))
  const args = { ids: ['c1-v2-1'], reason: '取消', confirm: false }
  const before = await hash()
  assert.equal((await call('forget', args)).preview, true)
  assert.equal(await hash(), before)
  const query = { query: '青桥', reason: '重做' }
  const preview = await call('forget', query)
  assert.equal(preview.total, 1)
  const result = await call('forget', { ...query, confirm: true, proposalHash: preview.proposalHash })
  assert.deepEqual(result.forgotten, args.ids)
  const after = await hash()
  await call('forget', { ...args, restore: true })
  assert.equal(await hash(), after)
})

test('rewriting away the latest fact reopens the previous version without reactivating an old draft', async (t) => {
  const { call, memory } = await workspace(t)
  for (const [n, place] of [[1, '青桥'], [2, '白桥']]) {
    const d = chapter(n, place)
    Object.assign(d.cards[0], { layer: 'L1', factKey: '林昭.位置' })
    await call('digest', d)
  }
  assert.equal((await memory()).cards[0].validTo, 1)
  await call('digest', chapter(2, '竹林', { replace: true }))
  const [old, retired] = (await memory()).cards
  assert.equal(old.validTo, null)
  assert.equal(old.supersededBy, null)
  assert.equal(retired.superseded, true)
  const hits = await call('recall', { chapter: 3, query: '桥' })
  assert.deepEqual(hits.results.map((hit) => hit.topic), ['青桥'])
})

test('archived summaries and restored cards cannot revive replaced chapters and receipts use committed revisions', async (t) => {
  const { call, memory } = await workspace(t)
  const commit = async (args) => {
    const result = await call('consolidate', args)
    const disk = await memory()
    assert.equal(result.receipt.revision, result.revision)
    assert.equal(result.revision, disk.meta.revision)
    assert.deepEqual(disk.audit.at(-1).receipt, result.receipt)
    return result
  }
  const applyProposal = async (kind) => {
    const args = { kind, chapter: 300, force: true, fromChapter: 1, toChapter: 1 }
    const p = await call('consolidate', { ...args, action: 'preview' })
    return commit({ ...args, action: 'apply', proposalHash: p.proposalHash, expectedRevision: p.proposal.revision })
  }
  await call('digest', chapter(1, '青桥'))
  const summary = await applyProposal('summary')
  const archive = await applyProposal('archive')
  await call('digest', chapter(2, '竹林'))
  const brief = async () => (await call('brief', { chapter: 3 })).markdown
  assert.match(await brief(), /青桥/)
  const rewrite = await call('digest', chapter(1, '白桥', { replace: true }))
  assert.doesNotMatch(await brief(), /青桥/)
  const restored = await commit({ action: 'restore', archiveId: archive.archiveId, expectedRevision: rewrite.revision })
  assert.equal((await memory()).cards.find((card) => card.id === 'c1-v1-1').superseded, true)
  assert.doesNotMatch(await brief(), /青桥/)
  const hits = await call('recall', { chapter: 2 })
  assert.deepEqual(hits.results.filter((hit) => hit.chapter === 1).map((hit) => hit.topic), ['白桥'])
  await commit({ action: 'rollback', kind: 'summary', summaryId: summary.summary.summaryId, expectedRevision: restored.revision })
})

test('state replay with forgotten evidence excludes just dependent patches and restore returns them', async (t) => {
  const { call, memory } = await workspace(t)
  const patch = (entityId, locationId) => ({ operations: [{ op: 'move', entityId, locationId }] })
  await call('digest', chapter(1, '青桥', { statePatch: patch('e:a', 'p:green') }))
  const ids = ['c1-v1-1']
  await call('forget', { ids, reason: '遗忘位置' })
  await call('digest', chapter(2, '白桥', { statePatch: patch('e:b', 'p:white') }))
  assert.deepEqual(Object.keys((await memory()).state.entities), ['e:b'])
  const brief = await call('brief', { chapter: 3 })
  assert.match(brief.markdown, /p:white/)
  assert.doesNotMatch(brief.markdown, /p:green/)
  await call('forget', { ids, reason: '恢复位置', restore: true })
  assert.equal((await memory()).state.entities['e:a'].locationId, 'p:green')
  await call('forget', { ids, reason: '仅遗忘第一章' })
  assert.equal((await memory()).state.entities['e:b'].locationId, 'p:white')
  assert.match((await call('brief', { chapter: 3 })).markdown, /p:white/)
})

test('invalid expectedRevision cannot disable optimistic concurrency', async (t) => {
  const { call, hash } = await workspace(t)
  await call('digest', chapter(1, '青桥'))
  const before = await hash()
  for (const expectedRevision of [0.5, -1, '1', null, 2 ** 53]) {
    await assert.rejects(call('digest', chapter(2, '白桥', { expectedRevision })), { code: 'bad-revision' })
  }
  assert.equal(await hash(), before)
})

test('late conductor events cannot re-enable a disposed session', async (t) => {
  const { dir } = await workspace(t)
  const hooks = {}
  const registered = []
  const agent = { id: 'disposed' }
  let lookups = 0
  let command
  const services = {
    commands: { register: (entry) => { command = entry } },
    workingDirectory: { ensure: async () => { lookups++; return dir } },
  }
  await apply({
    get: (key) => services[key], effect: (fn) => fn(), on: (key, fn) => { hooks[key] = fn },
    tools: { register: (_, options) => registered.push(options) },
  })
  const count = () => registered.filter(({ when }) => when({ agent })).length
  await hooks['agent/created']({ agent })
  await command.handler({ rawInput: 'on', agent })
  assert.equal(count(), 10)
  await hooks['agent/disposed']({ agent })
  const previous = lookups
  await hooks['novel-conductor/drive']({ sessionId: agent.id })
  await hooks['novel-conductor/drive']({ sessionId: agent.id, agent })
  assert.equal(lookups, previous)
  assert.equal(count(), 0)
})

test('quality check fails when there are no evaluable samples', async (t) => {
  const { dir } = await workspace(t)
  const script = fileURLToPath(new URL('../scripts/quality-eval.mjs', import.meta.url))
  await assert.rejects(promisify(execFile)(process.execPath, [script, '--dir', dir, '--check', '--json']),
    (error) => error.code === 1 && JSON.parse(error.stdout).summary.evaluated === 0)
})
