import { test, expect } from 'vitest'
import { commands, hitTest, xy, type XY } from '@cp-web/renderer-2d'
import { loadSample } from '../apps/web/src/scene.ts'
import { empty, reduceSelection, summary } from '../apps/web/src/selection.ts'

const ic = loadSample('IC Package')
const gallery = loadSample('Shape Gallery')
const camera = { x: 90, y: 65, scale: 40 }
const [board, outline] = ic.items!
const lead = ic.items!.find(i => i.kind === 'lead')!
const square = [xy(0, 0), xy(40, 0), xy(40, 40), xy(0, 40)]
const contour = { path: square, item: board, fill: false, highlight: false }

test.each([10, 80, 500])('all gallery contours and centers at %i px/mm', scale => {
  const paths = commands(gallery.items!, { ...camera, scale })
  for (const cmd of paths) {
    for (const p of cmd.path) expect(hitTest([cmd], p)).toEqual({ kind: 'hit', target: cmd.item })
    const xs = cmd.path.map(p => p.x), ys = cmd.path.map(p => p.y)
    const center = xy((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2)
    if (cmd.fill || cmd.item.kind === 'board' || scale >= 80) {
      expect(hitTest([cmd], center).kind).toBe(cmd.fill ? 'hit' : 'miss')
    }
  }
  const edge = paths[0].path[0]
  for (const delta of [4.999, 5, 5.001]) {
    expect(hitTest(paths, xy(edge.x - delta, edge.y)).kind).toBe(delta <= 5 ? 'hit' : 'miss')
  }
})

test('closing edge, corner, repeated and tiny edges, extreme and invalid coordinates', () => {
  const check = (p: XY, path = square) => hitTest([{ ...contour, path }], p).kind
  expect(check(xy(-5, 20))).toBe('hit')
  expect(check(xy(-3, -4))).toBe('hit')
  expect(check(xy(-3.001, -4))).toBe('miss')
  expect(check(xy(5, 0), [square[0], square[0]])).toBe('hit')
  expect(check(xy(5, 0), [xy(-1, 0), xy(-Number.MIN_VALUE, 0)])).toBe('miss')
  const max = Number.MAX_VALUE
  const diagonal = [xy(-max, -max), xy(max, max)]
  expect(check(xy(0, 7), diagonal)).toBe('hit')
  expect(check(xy(0, 8), diagonal)).toBe('miss')
  expect(check({ x: NaN, y: 0 })).toBe('invalid')
  expect(check(square[0], [{ x: Infinity, y: 1 }])).toBe('invalid')
})

test('normal order wins over overlays, interior and repeated hits', () => {
  const paths = commands(ic.items!, camera, [ic.items![3]])
  const layers = paths.filter(p => p.item.kind === 'land' && !p.highlight)
  expect(hitTest(layers, xy(-70, -25))).toEqual({ kind: 'hit', target: layers[1].item })
  const p = xy(camera.x - 4 * camera.scale, camera.y - 2.25 * camera.scale)
  for (let i = 0; i < 2; i++) expect(hitTest(paths, p)).toEqual({ kind: 'hit', target: lead })
  const filled = { ...contour, item: lead, fill: true }
  const upper = { ...filled, item: outline, path: square.map(v => xy(v.x + 25, v.y)) }
  expect(hitTest([filled, upper], xy(20, 20))).toEqual({ kind: 'hit', target: outline })
  expect(hitTest([contour, { ...contour, item: outline }], square[0])).toEqual({ kind: 'hit', target: outline })
  const sameKind = ic.items!.filter(i => i.kind === 'lead')
  expect(hitTest([filled, { ...filled, item: sameKind[1] }], square[0])).toEqual({ kind: 'hit', target: sameKind[1] })
})

test('explicit siblings, unique overlays, immutable targets, summary and exact subtraction', () => {
  const [a, b] = ic.items!.filter(i => i.kind === 'land')
  const parent = { id: a.id }
  const add = { shiftKey: true }, subtract = { ctrlKey: true }
  const first = reduceSelection(reduceSelection(empty, lead), parent, add)
  expect(reduceSelection(first, a, subtract)).toBe(first)
  const both = reduceSelection(reduceSelection(first, a, add), b, add)
  expect(Object.isFrozen(both) && both.every(Object.isFrozen)).toBe(true)
  expect(reduceSelection(both, parent, subtract)).toBe(both)
  expect(reduceSelection(both, b, add)).toBe(both)
  expect(reduceSelection(both, parent, add)).toEqual(first)
  expect(commands(ic.items!, camera, both).filter(c => c.highlight).map(c => c.item)).toEqual([a, b, lead])
  expect(summary(ic.rows.filter(r => both.some(t => t.id === r.id && t.layerId === r.layerId))))
    .toEqual({ 'Selected targets': 3, lead: 1, 'Layer · Top': 1, 'Layer · Soldermask_Top': 1 })
})

test('hidden rows never obscure locked or visible targets', () => {
  const paths = commands(gallery.items!, camera, gallery.rows.filter(r => !r.visible))
  expect(paths.some(c => c.highlight)).toBe(false)
  const locked = gallery.rows.find(r => r.locked)!
  const rectangle = paths.find(c => c.item.id === locked.id)!
  expect(hitTest(paths, rectangle.path[0])).toEqual({ kind: 'hit', target: rectangle.item })
  expect(hitTest(paths, xy(camera.x + 40 * camera.scale, camera.y))).toEqual({ kind: 'miss' })
})

test('object and layer UUIDs remain separate and parent qualified', () => {
  const [a, , b] = ic.items!.filter(i => i.kind === 'land')
  const layerId = a.layerId!
  const add = { shiftKey: true }
  const first = reduceSelection(empty, { id: a.id, layerId })
  const both = reduceSelection(first, { id: b.id, layerId }, add)
  expect(both).toHaveLength(2)
  expect(reduceSelection(both, { id: b.id, layerId }, { ctrlKey: true })).toEqual(first)
})
