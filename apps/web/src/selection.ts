import type { ObjectCollection } from '@cp-web/domain-model'
import type { BoxResult, Modifiers, Target } from '@cp-web/renderer-2d'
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
  return reduceBatch(previous, target ? [target] : [], keys)
}

export function boxTargets(result: BoxResult, visible: Selection, alt: boolean): Selection | undefined {
  // Validate misses too: a missing layer could turn partial containment into a Window hit.
  if (result.tests.length !== visible.length) return
  const groups = new Map<Target['id'], boolean>()
  const layers: Target[] = []
  for (const [i, item] of visible.entries()) {
    const test = result.tests[i]
    if (!test || !same(item, test.target) || typeof test.match !== 'boolean') return
    if (alt) {
      if (test.match) layers.push(item)
    } else {
      const prior = groups.get(item.id) ?? result.window
      groups.set(item.id, result.window ? prior && test.match : prior || test.match)
    }
  }
  return alt ? layers : [...groups].filter(([, match]) => match).map(([id]) => ({ id }))
}

export function reduceBatch(previous: Selection, targets: Selection, keys: Partial<Modifiers> = {}): Selection {
  const { shiftKey, ctrlKey, metaKey } = keys
  if (metaKey || (shiftKey && ctrlKey)) return previous
  // A mixed batch has no defined parent/child priority. Reject it atomically.
  // Exact subtraction cannot introduce a conflict.
  if (!ctrlKey && targets.length > 1) {
    const parents = new Set(targets.filter(t => t.layerId === undefined).map(t => t.id))
    if (targets.some(t => t.layerId !== undefined && parents.has(t.id))) return previous
  }
  const next = ctrlKey ? previous.filter(t => !targets.some(candidate => same(t, candidate))) :
    shiftKey ? previous.filter(t => !targets.some(candidate => candidate.id === t.id &&
      (candidate.layerId === undefined) !== (t.layerId === undefined))) : []
  if (!ctrlKey) {
    for (const target of targets) {
      if (!next.some(t => same(t, target))) next.push(identity(target))
    }
  }
  if (next.length === previous.length && next.every((t, i) => same(t, previous[i]))) return previous
  return next.length ? Object.freeze(next) : empty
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
