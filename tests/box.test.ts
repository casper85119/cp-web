import { expect, test } from 'vitest'
import { boxTest, commands, xy, type XY } from '@cp-web/renderer-2d'
import { loadSample } from '../apps/web/src/scene.ts'
import { boxTargets, empty, reduceBatch } from '../apps/web/src/selection.ts'

const gallery = loadSample('Shape Gallery')
const items = gallery.items!
const paths = commands(items, { x: 0, y: 0, scale: 100 })
const square = [xy(0, 0), xy(40, 0), xy(40, 40)]
function match(a: XY, b: XY, path = square, fill = false) {
  const result = boxTest([{ ...paths[0], path, fill }], a, b)
  if (result.kind !== 'box') throw Error('invalid')
  return result.tests[0].match
}

test('Window uses complete tessellated extents including rotations, both slots and four D directions', () => {
  for (const { path } of paths) {
    const xs = path.map(p => p.x), ys = path.map(p => p.y)
    const a = xy(Math.min(...xs), Math.min(...ys)), b = xy(Math.max(...xs), Math.max(...ys))
    expect(match(a, b, path)).toBe(true)
    expect(match(a, xy(b.x - 0.01, b.y), path)).toBe(false)
    expect(match(b, a, path)).toBe(true)
  }
  for (const { path } of paths.slice(1, 3)) {
    const x = Math.min(...path.map(p => p.x)), y = Math.min(...path.map(p => p.y))
    expect(match(xy(x + 1, y + 1), xy(x, y), path, true)).toBe(false)
  }
})

test('Crossing includes closing diagonal, tangency, collinear and zero-length edges without stroke tolerance', () => {
  expect(match(xy(22, 18), xy(18, 22))).toBe(true)
  expect(match(xy(22, 20), xy(20, 18))).toBe(true)
  expect(match(xy(22, 0), xy(18, -2))).toBe(true)
  expect(match(xy(22, -0.01), xy(18, -2))).toBe(false)
  expect(match(xy(1, 1), xy(0, 0), [square[0], square[0]])).toBe(true)
  for (const fill of [true, false]) expect(match(xy(30, 1), xy(29, 2), square, fill)).toBe(fill)
})

test('exact extremes, subnormal miss and whole-result rejection even after a match', () => {
  const m = Number.MAX_VALUE, tiny = Number.MIN_VALUE
  const diagonal = [xy(-m, -m), xy(m, m)]
  expect(match(xy(tiny, 0), xy(0, tiny), diagonal)).toBe(true)
  expect(match(xy(tiny, -tiny), xy(0, -1), diagonal)).toBe(false)
  for (const x of [NaN, Infinity, -Infinity]) {
    expect(boxTest([paths[0], { ...paths[1], path: [...square, { x, y: 0 }] }],
      xy(2000, 2000), xy(-2000, -2000)).kind).toBe('invalid')
  }
})

test('visible layers aggregate all/any, locked included, hidden and overlays excluded', () => {
  const full = boxTest(commands(items, { x: 0, y: 0, scale: 100 }, items), xy(-1100, -800), xy(1100, 800))
  if (full.kind !== 'box') throw Error('invalid')
  expect(boxTargets(full, items, true)).toEqual(items)
  expect(boxTargets(full, items, false)?.map(t => t.id)).toEqual([...new Set(items.map(i => i.id))])
  expect(items.some(i => i.id === gallery.rows.find(r => r.locked)!.id)).toBe(true)
  const [a, b] = items.filter(i => i.type?.startsWith('Soldermask'))
  const tests = full.tests.map(t => ({ ...t, match: t.target === b || t.target === items[0] }))
  const partial = { ...full, tests }
  expect(boxTargets(partial, items, false)).toEqual([{ id: items[0].id }])
  expect(boxTargets(partial, items, true)).toEqual([items[0], b])
  expect(boxTargets({ ...partial, window: false }, items, false)).toEqual([{ id: items[0].id }, { id: a.id }])
  expect(boxTargets(partial, items.slice(1), true)).toBeUndefined()
})

test('batch replace/add/subtract preserves unrelated order and exact qualified identities', () => {
  const [a, b, c] = items.filter(i => i.layerId)
  const parent = { id: a.id }, other = { id: items[0].id }
  const add = { shiftKey: true }, sub = { ctrlKey: true }
  const first = reduceBatch(empty, [parent, other, parent])
  const next = reduceBatch(first, [a, b], add)
  expect(next).toEqual(reduceBatch(empty, [other, a, b]))
  expect(Object.isFrozen(next) && next.every(Object.isFrozen)).toBe(true)
  expect(reduceBatch(next, [a, c], add)).toEqual(reduceBatch(empty, [other, a, b, c]))
  expect(reduceBatch(next, [parent], add)).toEqual([other, parent])
  expect(reduceBatch(next, [b, parent], sub)).toEqual(reduceBatch(empty, [other, a]))
  expect(reduceBatch(next, [parent], sub)).toBe(next)
  expect(reduceBatch(next, [a, b], add)).toBe(next)
  expect(reduceBatch(next, [other, a, b])).toBe(next)
  for (const keys of [add, sub, { metaKey: true }, { ...add, ...sub }]) expect(reduceBatch(next, [], keys)).toBe(next)
  expect(reduceBatch(next, [])).toBe(empty)
})

test('mixed parent and child batches reject Replace/Add atomically, Subtract remains exact', () => {
  const [a, b] = items.filter(i => i.layerId)
  const parent = { id: a.id }
  const previous = reduceBatch(empty, [items[0], a, b])
  for (const mixed of [[parent, items[1], a], [a, items[1], parent]]) {
    expect(reduceBatch(previous, mixed)).toBe(previous)
    expect(reduceBatch(previous, mixed, { shiftKey: true })).toBe(previous)
    expect(reduceBatch(previous, mixed, { ctrlKey: true })).toEqual(reduceBatch(empty, [items[0], b]))
  }
})
