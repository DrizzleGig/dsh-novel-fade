// Explicit provenance is optional. Only earlier cards in this book can be
// dependencies. A matching name, fact key or phrase never creates an edge.
import { currentEvidence } from './memory3d.js'
import { fail } from './schema.js'

export function bindSources(memory, chapter, inputs) {
  let evidence
  return inputs.map(input => {
    const ids = input?.sourceCardIds
    if (ids === undefined) return undefined
    if (!Array.isArray(ids) || ids.length > 12) fail('bad-card-source', '来源卡应为至多 12 个卡 ID')
    evidence ??= currentEvidence(memory)
    for (const id of ids) {
      const source = evidence.get(id)
      if (typeof id !== 'string' || !source || !(source.chapter < chapter)) {
        fail('bad-card-source', '来源卡必须是本书前文仍保留的当前版本，请核对卡 ID')
      }
    }
    return ids.length ? [...new Set(ids)] : undefined
  })
}

// Do not mutate later chapters or permanently retire their cards. A source may
// return after a soft restore. Resolve the DAG in chapter order, including stubs.
export function briefSnapshot(memory) {
  const stubs = Object.values(memory.archive?.stubs ?? {})
  const linked = [...memory.cards, ...stubs].filter(card => card.sourceCardIds?.length)
  const threads = memory.threads ?? []
  if (!linked.length && !threads.some(t => t.sourceCardIds?.length)) return memory
  const evidence = currentEvidence(memory)
  const broken = item => item.sourceCardIds?.some(id => !evidence.has(id))
  const blocked = new Set()
  for (const card of linked.sort((a, b) => a.chapter - b.chapter)) {
    if (broken(card)) {
      blocked.add(card.id)
      evidence.delete(card.id)
    }
  }
  const visible = threads.filter(thread => !broken(thread))
  if (!blocked.size && visible.length === threads.length) return memory
  const mask = card => blocked.has(card.id) ? { ...card, superseded: true } : card
  return {
    ...memory,
    cards: memory.cards.map(mask),
    threads: visible,
    ...(stubs.length ? { archive: { ...memory.archive, stubs: Object.fromEntries(stubs.map(c => [c.id, mask(c)])) } } : {}),
  }
}
