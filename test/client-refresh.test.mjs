import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { setImmediate as settle } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'

// Exercise the shipped hooks without bundling React or adding exports to the client.
const client = await readFile(new URL('../client.js', import.meta.url), 'utf8')
function mount() {
  let cursor = 0
  let timer
  const slots = []
  function changed(deps, old) {
    return !old || old.length !== deps.length || deps.some((item, i) => !Object.is(item, old[i]))
  }
  const react = {
    useRef(value) {
      const i = cursor++
      return slots[i] ??= { current: value }
    },
    useState(value) {
      const slot = react.useRef(value)
      return [slot.current, (next) => {
        slot.current = typeof next === 'function' ? next(slot.current) : next
      }]
    },
    useCallback(fn, deps) {
      const i = cursor++
      if (changed(deps, slots[i]?.deps)) slots[i] = { fn, deps }
      return slots[i].fn
    },
    useEffect(effect, deps) {
      const i = cursor++
      if (!changed(deps, slots[i]?.deps)) return
      slots[i]?.dispose?.()
      slots[i] = { deps, dispose: effect() }
    },
  }
  const document = { hidden: false, addEventListener() {}, removeEventListener() {} }
  let hooks
  runInNewContext(client.replace('const TAB_ID =', 'return { useProvenance, useSessionMode }; const TAB_ID ='), {
    window: { __ModuleLoader__: { load({ factory }) { hooks = factory(() => react) } } },
    document,
    setInterval(fn) { timer = fn },
    clearInterval() { timer = null },
  })
  return {
    render(name, ...args) { cursor = 0; return hooks[name](...args) },
    unmount() { for (const slot of slots) slot?.dispose?.() },
    tick() { timer?.() },
    document,
  }
}

for (const method of ['sourceSlice', 'artifact']) {
  test(`client ${method} reloads a submitted lookup even at the same revision and ignores late responses`, async () => {
    const ui = mount()
    const request = method === 'sourceSlice'
      ? { book: '夜渡', chapter: 1, query: '石桥' }
      : { book: '夜渡', artifactId: 'digest:ch1:v1', verify: true }
    const calls = []
    const remote = {
      [method](session, options) {
        assert.equal(session, 's')
        assert.deepEqual({ ...options }, request)
        return new Promise((resolve) => calls.push(resolve))
      },
    }
    const render = (snapshot) => ui.render('useProvenance', remote, 's', snapshot, method, request)
    const first = { book: request.book, revision: 2 }
    const second = { ...first }
    const third = { ...first }
    render(first)
    await settle()
    calls[0]({ value: 'old', ok: true })
    await settle()
    assert.equal(render(first).data, 'old')
    assert.equal(render(second).data, null)
    await settle()
    assert.equal(render(third).phase, 'loading')
    await settle()
    calls[2]({ value: 'fresh', ok: true })
    await settle()
    calls[1]({ value: 'late', ok: true })
    await settle()
    assert.equal(render(third).data, 'fresh')
    assert.equal(render({ book: '另一本' }).phase, 'idle')
    assert.equal(render(null).data, null)
    await settle()
    assert.equal(calls.length, 3)
    ui.unmount()
  })
}

test('mode sync skips hidden tabs and never lets a stale poll override a write', async () => {
  const ui = mount()
  const root = { current: { getClientRects: () => [{}] } }
  const pending = []
  let writes = 0
  const remote = {
    status: () => new Promise((resolve) => pending.push(resolve)),
    async setMode(session, on) { writes++; return { on } },
  }
  const render = () => ui.render('useSessionMode', remote, 's', root)
  render()
  pending[0]({ on: false })
  await settle()
  assert.equal(render().mode.on, false)
  ui.document.hidden = true
  ui.tick()
  ui.document.hidden = false
  ui.tick()
  assert.equal(pending.length, 2)
  await render().sync(true)
  pending[1]({ on: false })
  await settle()
  assert.equal(render().mode.on, true)
  ui.tick()
  pending[2]({ on: false, manualOn: true, controlled: true })
  await settle()
  assert.equal(render().mode.controlled, true)
  assert.equal(render().mode.on, false)
  ui.unmount()
  ui.tick()
  assert.equal(pending.length, 3)
  assert.equal(writes, 1)
})
