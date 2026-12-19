import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

import { toolDefinitions } from '../lib/tools.js'
import { readPanelSnapshot } from '../lib/panel.js'
import { bookFilePath, readMemory } from '../lib/store.js'
import {
  ingestChapter, readSourceIndex, sourceIndexPath, sourceDir, readSourceSlice,
  sourceChapterPath, sourcePendingPath, setSourceEnabled, removeChapter,
} from '../lib/source.js'

const exec = promisify(execFile)
const book = '原文隔离'
const source = '林昭经过青桥，雨声渐渐远了。'
const edited = '小满走上了雪山，没有找到旧路。'
const tools = Object.fromEntries(toolDefinitions().map(({ name, execute }) => [name, execute]))

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fade-io-'))
  process.env.DSH_HOME = join(dir, 'home')
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

function digest(dir, options = {}) {
  return tools.memo_digest({ dir, book, chapter: 1, text: source,
    cards: [{ topic: '青桥', gist: source, quote: '林昭经过青桥' }], ...options })
}

test('existing child ledgers survive a later parent ledger for all supported chapter names', async (t) => {
  const dir = await workspace(t)
  const children = ['正文', 'chapter', 'chapters', 'content'].map((name) => join(dir, name))
  for (const child of children) await digest(child, { source: false })
  await digest(dir, { text: edited, cards: [{ topic: '雪山', gist: edited }], source: false })
  const parent = await readFile(bookFilePath(dir, book))
  for (const child of children) {
    assert.equal((await readMemory(child, book)).memory.cards[0].topic, '青桥')
    await digest(child, { chapter: 2, source: false })
    assert.equal((await readMemory(child, book)).memory.cards.length, 2)
  }
  assert.deepEqual(await readFile(bookFilePath(dir, book)), parent)
})

test('digest and ingest resolve a chapter relative to the supplied directory before lifting', async (t) => {
  const dir = await workspace(t)
  await mkdir(join(dir, '.dsh-novel-beat'))
  const sub = join(dir, '正文')
  await mkdir(sub)
  const path = 'chapter.md'
  await writeFile(join(dir, path), edited)
  await writeFile(join(sub, path), source)
  const result = await digest(sub, { text: undefined, path })
  assert.equal(result.path, join(sub, path))
  await tools.memo_ingest({ dir: sub, book, chapter: 2, path })
  for (const ch of [1, 2]) assert.equal(await readFile(sourceChapterPath(dir, book, ch), 'utf8'), source)
  await assert.rejects(digest('.'), { code: 'bad-dir' })
})

test('corrupt index blocks every writer, missing index cannot authorize replacement', async (t) => {
  const dir = await workspace(t)
  const ingest = (text) => ingestChapter(dir, book, { chapter: 1, text })
  await ingest(source)
  const indexFile = sourceIndexPath(dir, book)
  const chapterFile = sourceChapterPath(dir, book, 1)
  const index = await readSourceIndex(dir, book)
  for (const invalid of ['{', 'null', '{}', '{"chapters":[null]}',
    JSON.stringify({ chapters: [...index.chapters, ...index.chapters] })]) {
    await writeFile(indexFile, invalid)
    for (const result of [await ingest(edited), await setSourceEnabled(dir, book, false), await removeChapter(dir, book, 1)]) {
      assert.equal(result.code, 'source-index-corrupt')
    }
    assert.equal(await readFile(indexFile, 'utf8'), invalid)
    assert.equal(await readFile(chapterFile, 'utf8'), source)
    await assert.rejects(readFile(sourcePendingPath(dir, book, 1)), { code: 'ENOENT' })
  }
  await rm(indexFile)
  assert.equal((await ingest(edited)).code, 'source-conflict')
  assert.equal(await readFile(chapterFile, 'utf8'), source)
  assert.equal((await ingest(source)).ok, true)
  assert.equal((await readSourceIndex(dir, book)).chapters.length, 1)
})

test('concurrent imports from one Host keep all files, bytes and sorted index rows', async (t) => {
  const dir = await workspace(t)
  const chapters = Array.from({ length: 8 }, (_, i) => i + 1)
  const result = await Promise.all(chapters.map((chapter) => tools.memo_ingest({ dir, book, chapter, text: source + chapter })))
  assert.ok(result.every((item) => item.ok))
  const index = await readSourceIndex(dir, book)
  assert.deepEqual(index.chapters.map((item) => item.chapter), chapters)
  assert.equal(index.bytes, 8 * Buffer.byteLength(source + '1'))
  for (const n of chapters) assert.equal((await readSourceSlice(dir, book, { chapter: n })).stale, false)
})

test('independent Node processes contend for the same source index and recover a dead owner', async (t) => {
  const dir = await workspace(t)
  const moduleURL = new URL('../lib/source.js', import.meta.url).href
  const lock = join(sourceDir(dir, book), '.index.lock')
  await mkdir(lock, { recursive: true })
  const { stdout } = await exec(process.execPath, ['-e', 'console.log(process.pid)'])
  await writeFile(join(lock, stdout.trim() + '-' + randomUUID()), '')
  const script = `
    import { ingestChapter } from '${moduleURL}'
    const [dir, book, start] = process.argv.slice(1)
    for (let n = 0; n < 4; n++) {
      const chapter = Number(start) + n
      const result = await ingestChapter(dir, book, { chapter, text: 'letter ' + chapter })
      if (!result.ok) throw new Error(result.code)
    }
  `
  const writers = await Promise.allSettled([1, 5, 9].map((start) =>
    exec(process.execPath, ['--input-type=module', '-e', script, dir, book, String(start)])))
  for (const writer of writers) if (writer.status === 'rejected') throw writer.reason
  const index = await readSourceIndex(dir, book)
  assert.deepEqual(index.chapters.map((item) => item.chapter), Array.from({ length: 12 }, (_, i) => i + 1))
  assert.equal(index.bytes, 99)
  assert.deepEqual((await readdir(sourceDir(dir, book))).filter((f) => f.includes('.lock') || f.includes('.tmp-')), [])
})

test('deep recall uses verified cache for text and file digests, never an unrelated current file', async (t) => {
  const dir = await workspace(t)
  const path = join(dir, 'chapter.md')
  await writeFile(path, source)
  await digest(dir, { text: undefined, path })
  await digest(dir, { chapter: 2 })
  await writeFile(path, edited)
  const recall = () => tools.memo_recall({ dir, book, chapter: 3, deep: true })
  const saved = await recall()
  assert.equal(saved.count, 2)
  for (const hit of saved.results) {
    assert.equal(hit.source, 'original')
    assert.equal(hit.excerpt, source)
  }
  await rm(sourceChapterPath(dir, book, 1))
  const missing = (await recall()).results.find((hit) => hit.chapter === 1)
  assert.equal(missing.source, 'memory')
  assert.equal(missing.excerpt, '')
  assert.equal(missing.stale, true)
  await writeFile(path, source)
  assert.equal((await recall()).results.find((hit) => hit.chapter === 1).excerpt, source)
})

test('panel source slice and memo_source both reject stale evidence when source was skipped on replace', async (t) => {
  const dir = await workspace(t)
  await digest(dir)
  await digest(dir, { text: edited, cards: [{ topic: '雪山', gist: edited }], source: false, replace: true })
  const panel = await readSourceSlice(dir, book, { chapter: 1 })
  const tool = await tools.memo_source({ dir, book, chapter: 1 })
  assert.equal(panel.stale, true)
  assert.equal(tool.stale, true)
  assert.equal(tool.expectedHash, panel.expectedHash)
  assert.notEqual(tool.expectedHash, panel.sha256)
  const snapshot = await readPanelSnapshot(dir, book, { chapter: 1 })
  assert.ok(snapshot.health.issues.some((item) => item.code === 'SOURCE_STALE'))
  const [hit] = (await tools.memo_recall({ dir, book, chapter: 2, deep: true })).results
  assert.equal(hit.source, 'memory')
  assert.equal(hit.excerpt, '')
})
