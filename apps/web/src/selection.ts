import type { ObjectCollection } from '@cp-web/domain-model'
import type { Modifiers, Target } from '@cp-web/renderer-2d'
import type { Row } from './scene.ts'

export type Selection = readonly Target[]
export const empty: Selection = Object.freeze([])
export function same(a: Target, b: Target) {
  return a.id === b.id && a.layerId === b.layerId
}
function identity({ id, layerId }: Target) {
  return Object.freeze(layerId === undefined ? { id } : { id, layerId })
}

export function reduceSelection(previous: Selection, target?: Target, keys: Partial<Modifiers> = {}): Selection {
  const { shiftKey, ctrlKey, metaKey } = keys
  if (metaKey || (shiftKey && ctrlKey)) return previous
  if (!target) return !previous.length || shiftKey || ctrlKey ? previous : empty
  const exists = previous.some(t => same(t, target))
  if (ctrlKey) return exists ? Object.freeze(previous.filter(t => !same(t, target))) : previous
  if (exists && (shiftKey || previous.length === 1)) return previous
  const retained = shiftKey ? previous.filter(t => t.id !== target.id ||
    (t.layerId !== undefined && target.layerId !== undefined)) : []
  return Object.freeze([...retained, identity(target)])
}

export function reconcile(collection: ObjectCollection, previous: Selection): Selection {
  const objects = new Map(collection.objects.map(o => [o.common.id, o]))
  const missing = previous.filter(t => {
    const object = objects.get(t.id)
    return object?.kind === 'land' && t.layerId !== undefined && !object.layers.some(l => l.id === t.layerId)
  })
  const fallback = new Set(missing.map(t => t.id))
  const next: Target[] = []
  for (const t of previous) {
    if (!objects.has(t.id)) continue
    if (!fallback.has(t.id)) next.push(t)
    else if (!next.some(other => other.id === t.id)) next.push(identity({ id: t.id }))
  }
  return next.every((t, i) => t === previous[i]) && next.length === previous.length ? previous : Object.freeze(next)
}

export function summary(rows: readonly Row[]) {
  const counts: Record<string, number> = { 'Selected targets': rows.length }
  for (const row of rows) {
    const category = row.layer ? 'Layer · ' + row.layer.type : row.object.kind
    counts[category] = (counts[category] ?? 0) + 1
  }
  return counts
}
