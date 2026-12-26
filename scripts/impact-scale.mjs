// Optional offline regression with real source files. No model or DSH required.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commitDigest } from '../lib/digest.js'
import { readImpact } from '../lib/impact.js'
import { ingestChapter } from '../lib/source.js'
import { memoryFileHash, mutateMemory } from '../lib/store.js'

const dir = await mkdtemp(join(tmpdir(), 'fade-impact-300-'))
process.env.DSH_HOME = join(dir, 'home')
const book = '三百章'
const originals = new Map()
try {
  await mutateMemory(dir, book, memory => {
    for (let chapter = 1; chapter <= 300; chapter++) {
      const quote = chapter === 3 ? '雨后约在东门交还铜钱。'
        : chapter % 7 === 0 ? '东门的守卫拨开人群。' : '林昭走过小路，提着灯。'
      const text = ('山径尽头有一家客栈。'.repeat(500) + quote).slice(-5000)
      const cards = [
        { topic: '雨后', gist: quote, quote, ...(chapter % 11 === 0 ? { sourceCardIds: ['c3-v1-1'] } : {}) },
        { topic: '客栈', gist: '在山径客栈', quote: '客栈' },
      ]
      commitDigest(memory, { book, chapter, text, cards })
      originals.set(chapter, text)
    }
    const quote = '雨后约在西渡交还铜钱。'
    commitDigest(memory, { book, chapter: 3, text: quote, cards: [{ topic: '雨后', gist: quote, quote }], replace: true })
    originals.set(3, quote)
  }, { create: true })
  for (const [chapter, text] of originals) assert.ok((await ingestChapter(dir, book, { chapter, text })).ok)
  const before = await memoryFileHash(dir, book)
  const matches = []
  for (const options of [{}, { filter: 'source' }, { filter: 'source', offset: 36 }]) {
    const start = performance.now()
    const result = await readImpact(dir, book, { chapter: 3, ...options })
    const elapsedMs = Math.round(performance.now() - start)
    assert.equal(result.coverage.checked, 297)
    assert.equal(result.coverage.cards, 594)
    assert.equal(result.commonCount, 297)
    assert.equal(result.counts.chapters, 66)
    assert.equal(result.counts.source, 42)
    assert.equal(result.counts.references, 27)
    assert.equal(result.rows.length, options.offset ? 6 : 36)
    if (options.filter === 'source') matches.push(...result.rows.map(r => r.chapter))
    console.log(JSON.stringify({ options, elapsedMs, counts: result.counts, commonCount: result.commonCount }))
  }
  assert.deepEqual(matches, Array.from({ length: 42 }, (_, i) => (i + 1) * 7))
  assert.equal(await memoryFileHash(dir, book), before)
  console.log('300 chapters, all 42 source hits, original ledger unchanged')
} finally {
  await rm(dir, { recursive: true, force: true })
}
