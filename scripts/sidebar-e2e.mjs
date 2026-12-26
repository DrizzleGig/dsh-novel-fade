// Optional offline Edge regression. Node >=22.15, esbuild, react, react-dom and
// playwright-core available to Node (e.g. via NODE_PATH). No plugin dependencies.
import assert from 'node:assert/strict'
import { createRequire, registerHooks } from 'node:module'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate as settle } from 'node:timers/promises'
import { BOOK, chapterFixture, commitFixtureChapter } from '../test-support/twenty.mjs'
import { mutateMemory, setSessionMode, bookFilePath } from '../lib/store.js'
import { ingestChapter } from '../lib/source.js'
import { commitDigest } from '../lib/digest.js'
import { toolDefinitions } from '../lib/tools.js'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')
const { buildSync } = require('esbuild')
// Use the shipped remote methods, stubbing only DSH injection and the transport.
const stubs = {
  '@deepseek-ai/dsh-session': 'export const SessionId = id => id',
  '@deepseek-ai/dsh-typert-protocol': 'export const Remote = () => () => {}; export class TypertRemoteService { constructor(ctx) { this.ctx = ctx } }',
}
const hook = registerHooks({
  resolve(id, context, next) {
    if (!Object.hasOwn(stubs, id)) return next(id, context)
    return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs[id]) }
  },
})
const { default: Remote } = await import('../lib/remote.js')
hook.deregister()
const root = await mkdtemp(join(tmpdir(), 'fade-ui-'))
const dir = join(root, 'workspace')
process.env.DSH_HOME = join(root, 'home')
await mkdir(dir)
const remote = new Remote({
  typert: { register() {} }, agents: { get: id => ({ id }) },
  workingDirectory: { ensure: () => dir },
  commands: { async execute(agent, cmd) {
    await setSessionMode(dir, agent.id, cmd === '/memo on' ? 'on' : 'off')
    return { result: { kind: 'success' } }
  } },
})
async function seed() {
  await mutateMemory(dir, BOOK, memory => {
    for (let i = 1; i <= 21; i++) commitFixtureChapter(memory, chapterFixture(i))
    return { ok: true }
  }, { create: true, meta: { title: BOOK } })
  for (let i = 1; i <= 21; i++) assert.ok((await ingestChapter(dir, BOOK, chapterFixture(i))).ok)
}

const ui = buildSync({
  stdin: { contents: `
    import React from 'react'
    import {createRoot} from 'react-dom/client'
    const h = React.createElement
    const header = createRoot(document.querySelector('header'))
    const pane = createRoot(document.querySelector('main'))
    let plugin, render
    window.__ModuleLoader__ = {load: spec => plugin = spec.factory(() => React)}
    const services = {
      'remote.memoMode': new Proxy({}, {get: (_, method) => (...args) => window.rpc(method, ...args)}),
      sidebarRightTabs: { register(def) { window.tabKind = def.kind } },
      sidebarRight: { openTab(kind) {
        if(kind !== window.tabKind) throw Error('wrong tab kind')
        render()
      } },
    }
    const ctx = {
      get: name => services[name], remote: {$mount() {}},
      effect: fn => fn(), inject: (_, fn) => fn(ctx),
      slots: {
        inject: (_, fn) => fn(),
        register(spec, component) {
          if (spec.name === 'sidebar.right.pane.tab') render = () => pane.render(h(component, spec.inject('test')))
          if (spec.name === 'conversation.session.header.utilities') header.render(h(component, spec.inject()))
        },
      },
    }
    window.start = () => plugin.apply(ctx)
  `, resolveDir: process.cwd() },
  nodePaths: require.resolve.paths('react'), bundle: true, write: false,
}).outputFiles[0].text
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1024, height: 900 } })
page.setDefaultTimeout(45000)
const errors = []
page.on('pageerror', error => errors.push(error.message))
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 200)) })
const el = selector => page.locator(selector)
const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
const shot = async name => {
  if (process.env.FADE_SHOTS) await el('aside').screenshot({ path: join(process.env.FADE_SHOTS, name + '.png') })
}
let intercept
try {
  await page.route('**/*', route => route.abort())
  await page.exposeFunction('rpc', async (method, id, options) => {
    const response = await remote[method](id, options)
    if (intercept) await intercept(method, options)
    return response
  })
  await page.setContent(`<style>body{margin:0;font:14px "Microsoft YaHei";background:#f5f6f8}header{padding:7px;display:flex;align-items:center;justify-content:flex-end;height:32px}main{height:850px}aside{width:380px}</style>
    <button id="outside" style="position:absolute;right:0">宿主</button><aside><header></header><main></main></aside>`)
  await page.addScriptTag({ content: ui })
  await page.addScriptTag({ content: await readFile(new URL('../client.js', import.meta.url), 'utf8') })
  await page.evaluate(() => { window.__FADE_SCHEME__ = 'light'; return window.start() })
  await button('长篇记忆').click()
  await el('.fade-welcome').waitFor()
  assert.equal(await button('写前简报').count(), 0)
  assert.equal((await remote.status('test')).on, false)
  await el('.fade-switch').click()
  await el('.fade-switch[data-on="1"]').waitFor()
  await shot('empty')
  await seed()
  const original = await readFile(bookFilePath(dir, BOOK))
  await button('刷新').click()
  await el('.fade-issue').first().waitFor()
  await shot('overview')
  const dialog = page.getByRole('dialog')
  const checkWidth = async () => {
    const overflow = await el('.fade-head,.fade-body,.fade-sheet-body,.fade-sheet-foot,.fade-foot')
      .evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.clientWidth + 1)
        .map(node => [node.className, node.clientWidth, node.scrollWidth]))
    assert.deepEqual(overflow, [])
  }
  await el('#outside').click()
  await page.keyboard.press('b')
  assert.equal(await dialog.count(), 0)
  const issue = text => el('.fade-issue').filter({ hasText: text })
  if (!await issue('生成简报').count()) await button(/展开/).click()
  await issue('生成简报').click()
  await el('.fade-sum').waitFor()
  assert.match(await dialog.innerText(), /第 22 章/)
  assert.equal(await button('写前核对 v2').getAttribute('aria-pressed'), 'true')
  await button('1000').click()
  await page.getByText(/当前为缩略预览/).waitFor()
  await shot('brief-warning')
  await button('自由预算 v1').click()
  await el('.fade-sum').filter({hasText:'1800'}).waitFor()
  await button('写前核对 v2').click()
  await button('上一章').click()
  await button('下一章').click()
  await button('2200').click()
  await el('.fade-sum').filter({hasText:'2200'}).waitFor()
  await button('本章').click()
  await button('1400').click()
  await el('.fade-sum').filter({hasText:'1400'}).waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), button('导出 .md').click()])
  assert.match(download.suggestedFilename(), /第22章/)
  const tool = toolDefinitions().find(entry => entry.name === 'memo_brief')
  const modelBrief = await tool.execute({ dir, book: BOOK, chapter: 22 })
  assert.equal(modelBrief.briefVersion, 2)
  assert.equal(await readFile(await download.path(), 'utf8'), modelBrief.markdown)
  // Do not touch the machine clipboard.
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async text => { window.copied = text } },
  }))
  await button('复制简报').click()
  assert.equal(await page.evaluate(() => window.copied), await readFile(await download.path(), 'utf8'))
  await shot('brief')
  await button(/核对简报引用/).click()
  await dialog.locator('.fade-mcard').first().click()
  await button('返回上一级').click()
  await page.keyboard.press('Escape')
  assert.match(await dialog.innerText(), /写前简报/)
  await button('关闭').click()
  await issue('查看线索').click()
  assert.match(await dialog.innerText(), /铜钱背面/)
  await shot('threads')
  await button('查看章节卡').first().click()
  await el('.fade-mcard').first().waitFor()
  assert.match(await el('.fade-mcard').first().innerText(), /第 3 章/)
  await button('写前简报').click()
  assert.match(await dialog.innerText(), /第 22 章/)
  await page.keyboard.press('Escape')
  await button('全部').click()
  await el('.fade-mcard').filter({hasText:'第 21 章'}).first().waitFor()
  await shot('cards')
  await el('.fade-mcard').filter({hasText:'第21枚铜钱'}).first().click()
  await shot('card')
  await button('回查原句').click()
  await el('mark').waitFor()
  assert.match(await el('mark').innerText(), /铜钱/)
  await shot('quote')
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: '沈砚', exact: true }).click()
  await dialog.locator('.fade-mcard').first().click()
  await button('返回上一级').click()
  assert.match(await dialog.innerText(), /按章记忆/)
  await button('关闭').click()
  await button('加载更多').click()
  await el('.fade-mcard').nth(64).waitFor()
  assert.equal(await el('.fade-mcard').count(), 65)
  await button('溯源').click()
  await button('原文').click()
  await el('[aria-label="搜原文"]').fill('铜钱')
  await button('定位').click()
  await el('mark').waitFor()
  assert.equal(await el('mark').innerText(), '铜钱')
  assert.ok((await el('mark').boundingBox()).y < 850)
  await shot('source')
  await el('[aria-label="选择原文章节"]').selectOption('2')
  await el('.fade-sourcemeta').filter({hasText:'第 2 章'}).waitFor()
  await button('时间线').click()
  await button('查看收据').first().click()
  await el('.fade-artifact-row').waitFor()
  await button('验证').click()
  await page.getByText('校验通过', {exact:true}).waitFor()
  await shot('receipt')
  await button('总览').click()
  await el('aside').evaluate(node => { node.style.width = '300px' })
  await checkWidth()
  await shot('narrow')
  await button('写前简报').click()
  await el('.fade-sum').waitFor()
  await shot('narrow-brief')
  await checkWidth()
  await button('关闭').click()
  await page.evaluate(() => { window.__FADE_SCHEME__ = 'dark'; document.body.classList.add('dark') })
  await el('[data-scheme="dark"]').waitFor()
  await shot('dark')
  await button('打开记忆衰退曲线').click()
  await el('.fade-curve-hero').waitFor()
  await shot('curve')
  await checkWidth()
  await dialog.locator('circle[tabindex="0"]').focus()
  await page.keyboard.press('ArrowRight')
  await button(/在记忆里看第/).waitFor()
  await button('关闭').click()
  await button('总览').focus()
  await page.keyboard.press('/')
  const search = el('[aria-label="搜记忆"]')
  await search.waitFor()
  assert.ok(await search.evaluate(e => e === document.activeElement))
  await search.fill('枯井')
  await el('.fade-mcard').filter({hasText:'枯井'}).first().waitFor()
  await button('刷新').click()
  await el('.fade-mcard').filter({hasText:'枯井'}).first().waitFor()
  assert.equal(await search.inputValue(), '枯井')
  intercept = (method, opts) => {
    if (method === 'panel' && opts.query === '铜钱') throw new Error('模拟检索中断')
  }
  await search.fill('铜钱')
  await el('.fade-error').waitFor()
  assert.equal(await el('.fade-mcard').count(), 0)
  intercept = null
  await button('重试').click()
  await el('.fade-mcard').first().waitFor()
  await search.fill('')
  const other = '白石驿'
  await mutateMemory(dir, other, memory => commitDigest(memory, {
    book: other, chapter: 1, text: '夜雨打湿了青石板，驿门落锁。',
    cards: [{ topic: '落锁', gist: '驿门落锁。', quote: '驿门落锁。', salience: 3 }],
  }), { create: true, meta: { title: other } })
  await button('刷新').click()
  const select = el('[aria-label="切换书"]')
  await select.waitFor()
  assert.equal(await select.inputValue(), BOOK)
  const started = Promise.withResolvers()
  const release = Promise.withResolvers()
  intercept = async (method, opts) => {
    if (method === 'panel' && opts.offset) {
      started.resolve()
      await release.promise
    }
  }
  await button('加载更多').click()
  await button('加载中…').waitFor()
  await Promise.race([started.promise, new Promise((_, reject) => {
    const timeout = setTimeout(() => reject(new Error('Page request never started')), 20000)
    started.promise.then(() => clearTimeout(timeout))
  })])
  await select.selectOption(other)
  await button('记忆').click()
  await el('.fade-mcard').filter({hasText:'落锁'}).waitFor()
  release.resolve()
  await settle()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.equal(await el('.fade-mcard').count(), 1)
  assert.equal(await select.inputValue(), other)
  await assert.rejects(remote.impact('test', {book: '不存在的书', chapter: 3}), /重新选择/)
  // A late volume rewrite. The reader must be able to inspect the evidence,
  // then go back to the exact same filtered report without editing the book.
  const save = toolDefinitions().find(t => t.name === 'memo_digest').execute
  const digest = (chapter, quote, card, opts) => save({
    dir, book: other, chapter, text: '林昭收起了信。' + quote,
    cards: [{ topic: '雨夜之约', gist: quote, quote, ...card }], ...opts,
  })
  await digest(3, '子时在东门交还铜钱。', {}, { threads: [{ text: '东门交还铜钱后谁来接应' }] })
  const sourceCardIds = ['c3-v1-1']
  await digest(5, '她还记得，子时在东门交还铜钱。', { topic: '旧信', sourceCardIds },
    { threads: [{ text: '收信人何时露面', dueChapter: 12, sourceCardIds }] })
  await digest(6, '掌柜绕到东门等了整夜。', { topic: '掌柜等人' })
  await digest(3, '改在西渡交还铜钱。', {}, { replace: true, threads: [{ text: '西渡的摆渡人为何失踪' }] })
  const untouched = await readFile(bookFilePath(dir, other))
  await button('总览').click()
  await button('刷新').click()
  await el('.fade-impact-launch').click()
  const summary = el('.fade-impact-summary')
  await summary.waitFor()
  assert.match(await summary.innerText(), /2 条引用/)
  await checkWidth()
  await shot('impact-dark')
  await page.evaluate(() => { window.__FADE_SCHEME__ = 'light'; document.body.classList.remove('dark') })
  await el('[data-scheme="light"]').waitFor()
  await el('aside').evaluate(node => { node.style.width = '380px' })
  await el('summary').click()
  assert.match(await summary.innerText(), /东门交还铜钱/)
  assert.match(await summary.innerText(), /西渡交还铜钱/)
  await checkWidth()
  await shot('impact-compare')
  await el('summary').click()
  await button('伏笔 1').click()
  assert.match(await dialog.innerText(), /第 12 章前处理/)
  await button('记忆 1').click()
  await button('查看记忆卡').click()
  await button('返回上一级').waitFor()
  await dialog.getByText('旧信', { exact: true }).first().waitFor()
  assert.match(await dialog.innerText(), /旧信/)
  await page.keyboard.press('Escape')
  assert.equal(await button('记忆 1').getAttribute('aria-pressed'), 'true')
  await button('后文 1').click()
  await button('定位原句').click()
  await dialog.locator('mark').waitFor()
  assert.match(await dialog.locator('mark').innerText(), /东门/)
  await button('返回上一级').click()
  const reviewFilter = el('[aria-label="处理状态"]')
  await button('稍后处理').click()
  await button('撤销').waitFor()
  await button('查看稍后处理').click()
  await button('移回待处理').waitFor()
  assert.equal(await reviewFilter.inputValue(), 'later')
  await button('已修正').click()
  await button('撤销').click()
  await button('移回待处理').waitFor()
  assert.match(await dialog.innerText(), /已撤销/)
  await button('关闭').click()
  await el('.fade-impact-launch').click()
  await reviewFilter.waitFor()
  assert.equal(await reviewFilter.inputValue(), 'pending')
  await button('全部 2').waitFor()
  await button('伏笔 1').click()
  await button('确认无影响').click()
  await button('撤销').waitFor()
  await reviewFilter.selectOption('unaffected')
  await button('移回待处理').waitFor()
  assert.match(await dialog.innerText(), /收信人何时露面/)
  await button('移回待处理').click()
  await button('撤销').waitFor()
  await reviewFilter.selectOption('later')
  await button('移回待处理').click()
  await button('撤销').waitFor()
  await reviewFilter.selectOption('pending')
  await button('全部 3').waitFor()
  await el('aside').evaluate(node => { node.style.width = '300px' })
  await button('记忆 1').click()
  await button('已修正').click()
  await button('撤销').waitFor()
  await checkWidth()
  await shot('review-undo')
  await button('继续处理 2 条').click()
  await button('全部 2').waitFor()
  await reviewFilter.selectOption('fixed')
  await button('移回待处理').waitFor()
  await checkWidth()
  await shot('review-fixed')
  await button('移回待处理').click()
  await button('撤销').waitFor()
  await reviewFilter.selectOption('pending')
  await button('全部 3').waitFor()
  await el('aside').evaluate(node => { node.style.width = '380px' })
  await shot('review-pending')
  // A reply can be lost after the server commits. Re-read, don't replay.
  let writes = 0
  intercept = method => {
    if (method === 'reviewImpact') { writes++; throw new Error('模拟回执丢失') }
  }
  await button('稍后处理').first().click()
  await button('重新读取').waitFor()
  assert.equal(writes, 1)
  assert.ok(await button('已修正').first().isDisabled())
  intercept = null
  await button('重新读取').click()
  await button('全部 2').waitFor()
  await reviewFilter.selectOption('later')
  await button('移回待处理').click()
  await button('撤销').waitFor()
  await reviewFilter.selectOption('pending')
  await button('全部 3').waitFor()
  await el('[aria-label="旧设定关键词"]').fill('东门')
  await button('查找').click()
  await button('后文 2').click()
  assert.equal(await button('定位原句').count(), 2)
  await shot('impact-search')
  await button('关闭').click()
  await button('溯源').click()
  await button('时间线').click()
  await button('改稿影响').first().click()
  await summary.waitFor()
  await shot('impact-overview')
  // A separate source replacement can happen without a ledger revision bump.
  const swapped = await ingestChapter(dir, other, {
    chapter: 5, text: '另一个版本只提到北山。', replace: true,
  })
  assert.equal(swapped.ok, true)
  await button('定位原句').click()
  await dialog.locator('.fade-error').waitFor()
  assert.match(await dialog.innerText(), /原文版本已变化/)
  assert.doesNotMatch(await dialog.innerText(), /北山/)
  await button('返回上一级').click()
  await button('关闭').click()
  assert.deepEqual(await readFile(bookFilePath(dir, other)), untouched)
  // Once the new version is committed, the previous panel must not silently
  // combine a fresh report with its old card navigation.
  await digest(3, '改在南桥交还铜钱。', {}, { replace: true })
  await button('改稿影响').first().click()
  await dialog.locator('.fade-error').waitFor()
  assert.match(await dialog.innerText(), /关闭详情并刷新/)
  await button('关闭').click()
  await button('总览').click()
  await button('刷新').click()
  await el('.fade-impact-launch').click()
  await button('查看 v1').click()
  await summary.waitFor()
  assert.equal(await el('[aria-label="对照旧版"]').inputValue(), '1')
  assert.match(await dialog.innerText(), /2 条引用/)
  assert.match(await dialog.innerText(), /第 5 章缺原文或版本不符/)
  await button('关闭').click()
  await assert.rejects(remote.panel('test', {book: '不存在的书'}), /重新选择/)
  await assert.rejects(remote.brief('test', {book: '不存在的书'}), /重新选择/)
  await el('.fade-switch').click()
  await el('.fade-switch[data-on="0"]').waitFor()
  assert.equal((await remote.status('test')).on, false)
  assert.deepEqual(await readFile(bookFilePath(dir, BOOK)), original)
  assert.deepEqual(errors, [])
  console.log('Edge sidebar navigation, source, export, book isolation, impact, decisions, undo, lost reply recovery and stale guards OK')
} catch (error) {
  console.error(error.message, errors, (await el('aside').innerText()).slice(-540))
  await shot('failure')
  throw error
} finally {
  await browser.close()
  await rm(root, { recursive: true, force: true })
}
