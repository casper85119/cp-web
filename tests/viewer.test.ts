import { test, expect } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import { point2D, createObjectId } from '@cp-web/domain-model'
import { createOblong, createCircle, placeShape, transform2D } from '@cp-web/geometry-core'
import { createObjectCollection, createBoard } from '@cp-web/application-core'
import { commands, box, fit, xy, pan, zoom } from '@cp-web/renderer-2d'
import { build } from '../apps/web/src/samples.ts'
import { project, properties } from '../apps/web/src/scene.ts'

const ic = project(build('IC Package'))
const gallery = project(build('Shape Gallery'))
const unit = { x: 0, y: 0, scale: 1 }
test('paired pins and deterministic layer identities', () => {
  const objects = ic.collection.objects
  const pins = ['1', '2', '3', '4', '5', '6', '7', '8']
  expect(objects.filter(o => o.kind === 'lead').map(o => o.pinNumber).sort()).toEqual(pins)
  const lands = objects.filter(o => o.kind === 'land')
  expect(lands.map(o => o.pinNumber).sort()).toEqual(pins)
  for (const land of lands) expect(land.layers.map(l => l.type)).toEqual(['Top', 'Soldermask_Top'])
  expect(project(build('IC Package')).rows.map(r => r.layerId ?? r.id)).toEqual(ic.rows.map(r => r.layerId ?? r.id))
})
test('hidden layers excluded from fit but retain own properties', () => {
  const layers = gallery.rows.filter(r => r.layer)
  expect(new Set(layers.map(r => r.layer?.type)).size).toBe(8)
  expect(layers.filter(r => !r.visible).map(r => properties(r).Visible)).toEqual([false, true])
  const visible = gallery.items.map(i => box(i.bounds))
  expect(fit(xy(248, 188), visible)?.camera).toEqual({ x: 124, y: 94, scale: 10 })
  expect(visible.every(b => b.right <= 10 && b.left >= -10)).toBe(true)
  for (const row of gallery.rows.filter(r => !r.visible)) {
    expect(commands(gallery.items, unit, [row]).some(c => c.highlight)).toBe(false)
  }
})
test('paint order, overlay scope, properties and immutability', () => {
  const snapshot = JSON.stringify(gallery.collection)
  const object = gallery.collection.objects[0]
  const stack = gallery.rows.filter(r => r.object.common.name === 'Offset stack')
  expect(properties(stack[0])).not.toHaveProperty('Shape')
  expect(properties(stack[2])).toMatchObject({ 'Local X': '0.65', 'Local rotation': '45°', Primary: false })
  expect(properties(stack[1])).not.toHaveProperty('Name')
  expect(properties(stack[1])).toHaveProperty('Primary', true)
  const camera = pan(zoom(unit, xy(2, 3), -20, 0, 40), 2, 4)
  const draw = commands(gallery.items, camera, [stack[0]])
  expect(draw.slice(-3).map(c => c.highlight && c.item.type)).toEqual(['Top', 'Bottom', 'Drill'])
  expect(draw.slice(0, 9).map(c => c.fill)).toEqual([...Array(5).fill(false), ...Array(4).fill(true)])
  expect(draw[0].item.kind).toBe('board')
  for (const row of [stack[2], gallery.rows.find(r => r.locked)!]) {
    expect(commands(gallery.items, camera, [row]).filter(c => c.highlight).map(c => c.item.layerId ?? c.item.id))
      .toEqual([row.layerId ?? row.id])
  }
  expect(gallery.collection.objects[0]).toBe(object)
  expect(JSON.stringify(gallery.collection)).toEqual(snapshot)
})
test('independent rotated corner and curved extrema in reflected coordinates', () => {
  const paths = commands(gallery.items, { ...unit, scale: 100 }).map(c => c.path)
  expect(paths[1][0].x).toBeCloseTo(100 * (-7.5 - 1.5 * Math.sqrt(3) / 2 + 0.5))
  expect(paths[1][0].y).toBeCloseTo(-100 * (4.5 - 0.75 - Math.sqrt(3) / 2))
  function extents(index: number, expected: number[]) {
    const xs = paths[index].map(p => p.x), ys = paths[index].map(p => p.y)
    const actual = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    actual.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThanOrEqual(0.5))
  }
  extents(2, [-385, -115, -585, -315])
  extents(3, [70, 430, -535, -365])
  extents(4, [665, 835, -630, -270])
  for (let i = 0; i < 4; i++) {
    const x = -750 + i * 500
    extents(paths.length - 4 + i, [x - 150, x + 150, -150, 150])
    const [dx, dy] = [[-150, 0], [150, 0], [0, -150], [0, 150]][i]
    expect(paths[paths.length - 4 + i].some(p => Math.hypot(p.x - x - dx, p.y - dy) < 12)).toBe(true)
  }
})
test('unrepresentable visible bounds propagate, never replaced by local geometry', () => {
  const shape = createCircle({ radius: d('1e400') })
  const placedShape = placeShape(shape, transform2D(point2D(d('0'), d('0')), d('0')))
  const item = createBoard({ id: createObjectId('2ac1b0ad-f878-4812-82b2-dcb65208c8c8'), name: 'large', placedShape })
  expect(() => project(createObjectCollection([item]))).toThrow(RangeError)
})

test('rotated capsule fit uses swept extrema and retains exact property strings', () => {
  const x = '2.1234567890123456789'
  const shape = createOblong({ width: d('6'), height: d('2') })
  const placedShape = placeShape(shape, transform2D(point2D(d(x), d('0')), d('30')))
  const board = createBoard({ id: createObjectId('92c1b0ad-f878-4812-82b2-dcb65208c8c8'), name: 'capsule', placedShape })
  const scene = project(createObjectCollection([board]))
  const bounds = box(scene.items[0].bounds)
  // Radius 1 around endpoints of a length-4 segment inclined at 30 degrees.
  expect(bounds.top).toBe(2)
  expect(bounds.bottom).toBe(-2)
  expect(bounds.right - bounds.left).toBeCloseTo(2 + 2 * Math.sqrt(3), 12)
  expect(fit(xy(300, 128), [bounds])?.camera.scale).toBe(20)
  expect(properties(scene.rows[0])['World X']).toBe(x)
  expect(properties(scene.rows[0])).not.toHaveProperty('Pin number')
})

test('secondary corner uses composed rotation and parent-rotated offset', () => {
  const row = gallery.rows.find(r => r.layer?.type === 'Bottom')!
  const item = gallery.items.find(i => i.layerId === row.layerId)!
  const corner = commands([item], unit)[0].path[0]
  const angle = 75 * Math.PI / 180
  const x = -7.5 + 0.65 * Math.sqrt(3) / 2 - 0.15
  const y = -4.5 + 0.325 + 0.3 * Math.sqrt(3) / 2
  expect(corner.x).toBeCloseTo(x - Math.cos(angle) + 0.5 * Math.sin(angle), 12)
  expect(corner.y).toBeCloseTo(-y + Math.sin(angle) + 0.5 * Math.cos(angle), 12)
})
