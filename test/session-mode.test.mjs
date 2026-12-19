import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { apply } from '../index.js'
import { resolveMode } from '../lib/mode.js'
import { getSessionMode } from '../lib/store.js'

test('mode follows the current session and fails closed when isDriving fails', () => {
  const conductor = { isDriving: (id) => id === 'a' }
  const ctx = { get: (name) => name === 'novelConductor' ? conductor : null }
  assert.deepEqual(resolveMode(ctx, 'a', false), { on: true, manualOn: false, controlled: true })
  assert.deepEqual(resolveMode(ctx, 'b', true), { on: false, manualOn: true, controlled: true })
  assert.equal(resolveMode(ctx, null, true).on, false)
  conductor.isDriving = () => { throw new Error('unavailable') }
  assert.equal(resolveMode(ctx, 'a', true).on, false)
  assert.deepEqual(resolveMode({}, 'a', true), { on: true, manualOn: true, controlled: false })
})

test('tool visibility, command status and the sidebar agree without changing the stored preference', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'fade-mode-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const agent = { id: 'active' }
  const hooks = {}
  const tools = []
  let driving = false
  let command
  const services = {
    commands: { register(entry) { command = entry } },
    workingDirectory: { ensure: async () => dir },
    novelConductor: { isDriving: (id) => id === agent.id && driving },
  }
  const ctx = {
    get: (name) => services[name], effect: (fn) => fn(),
    on: (name, fn) => { hooks[name] = fn },
    tools: { register: (_, opts) => tools.push(opts) },
  }
  await apply(ctx)
  await hooks['agent/created']({ agent })
  const run = (rawInput) => command.handler({ agent, rawInput })
  const check = async (on, manualOn) => {
    const { mode } = await getSessionMode(dir, agent.id)
    assert.equal(mode, manualOn ? 'on' : 'off')
    assert.equal(resolveMode(ctx, agent.id, mode === 'on').on, on)
    assert.equal(tools.filter((tool) => tool.when({ agent })).length, on ? 10 : 0)
    assert.match((await run('status')).text, on ? /褪色记忆：开/ : /褪色记忆：关/)
  }
  await run('on')
  await check(false, true)
  driving = true
  await hooks['novel-conductor/drive']({ agent })
  await check(true, true)
  await run('off')
  await check(true, false)
  delete services.novelConductor
  await hooks['novel-conductor/drive']({ agent })
  await check(false, false)
})
