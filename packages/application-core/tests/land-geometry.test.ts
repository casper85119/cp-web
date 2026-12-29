import { expect, test } from 'vitest'
import { decimal as d, type DecimalValue } from '@cp-web/shared'
import {
  point2D, createObjectId, createPadstackLayerId,
  type Land, type PadstackLayerId, type Shape, type Transform2D,
} from '@cp-web/domain-model'
import * as a from '@cp-web/application-core'
import * as g from '@cp-web/geometry-core'

const p = (x = '0', y = '0') => point2D(d(x), d(y))
const t = (x = '0', y = '0', r = '0') => g.transform2D(p(x, y), d(r))
const size = (width: string, height = '4') => ({ width: d(width), height: d(height) })
const rect = g.createRectangle(size('4'))
const circle = g.createCircle({ radius: d('1') })
const id = (n: string) => createPadstackLayerId('550e8400-e29b-41d4-a716-44665544000' + n)
const first = id('1')
const second = id('2')
const third = id('3')
const extra = a.createPadstackLayer({ id: third, type: 'Drill', shape: circle })
function make(parent = t('10', '20'), secondary = t('0.5'), primary = t(), shape: Shape = rect) {
  return a.createLand({
    name: 'Land', id: createObjectId(first), transform: parent,
    layers: [
      a.createPadstackLayer({ id: first, type: 'Top', shape, transform: primary }),
      a.createPadstackLayer({ id: second, type: 'Bottom', shape: rect, transform: secondary }),
      extra,
    ],
  })
}
const world = a.getPadstackLayerWorldTransform
const resize = a.resizePadstackLayer
const local = (land: Land, index: number) => land.layers[index].placedShape.transform
function at(frame: Transform2D, x: string, y: string, rotation = '0') {
  expect(g.pointsEqual(frame.position, p(x, y))).toBe(true)
  expect(frame.rotation.equals(d(rotation))).toBe(true)
  expect(Object.isFrozen(frame)).toBe(true)
}
// Small-scale analytic values only. Absolute test error is independent of production guards.
const root2 = '1.41421356237309504880168872420969807856967187538'
const root3 = '1.73205080756887729352744634150587236694280525381'
function near(value: DecimalValue, expected: string) {
  expect(value.subtract(d(expected)).abs().compare(d('1e-37'))).toBeLessThanOrEqual(0)
}

test('D-N01 D-N02 cardinal centers, exact zero and modular angles', () => {
  const land = make(t('10', '20', '90'), t('0.15'))
  at(world(land, second.toUpperCase() as PadstackLayerId), '10', '20.15', '90')
  const rotated = make(t('10', '20', '350'), t('0', '0', '30'))
  at(world(rotated, second), '10', '20', '20')
  at(local(rotated, 1), '0', '0', '30')
  const precise = '1.000000000000000000000000000000000000000001'
  at(g.composeTransforms(t(precise, '0', '45'), t()), precise, '0', '45')
  at(g.composeTransforms(t(), t(precise)), precise, '0')
  expect(() => g.composeTransforms(t(), { ...t(), rotation: d('360') })).toThrow(RangeError)
})

test('D04–08 hidden locked arc extrema and union survive reorder and type change', () => {
  const base = make(t(), t('10', '0', '90'), t('0', '0', '45'), circle)
  const reordered = a.reorderPadstackLayers(a.setPadstackLayerType(base, second, 'Internal'), [third, second, first])
  const land = a.setObjectLocked(a.setPadstackLayerLocked(
    a.setPadstackLayerVisible(reordered, second, false), second, true), true)
  const components = a.getPadstackLayerWorldComponents(land, first)
  expect(components.map(c => c.key)).toEqual(circle.components.map(c => c.key))
  expect(components[0].geometry.kind).toBe('arc')
  const bounds = (b: g.BoundingBox2D) => [b.minX, b.minY, b.maxX, b.maxY].map(v => v.toString())
  expect(bounds(a.getPadstackLayerWorldBounds(land, first))).toEqual(['-1', '-1', '1', '1'])
  expect(bounds(a.getPadstackLayerWorldBounds(land, second))).toEqual(['8', '-2', '12', '2'])
  for (const value of [base, land]) {
    expect(bounds(a.getLandWorldBounds(value))).toEqual(['-1', '-2', '12', '2'])
    at(value.transform, '0', '0')
  }
})

test('D09–13 absolute parent and local edits share untouched nodes and preserve history', () => {
  const old = make()
  const moved = a.setLandPosition(old, p('-1', '3'))
  const rotated = a.setLandRotation(moved, d('-90'))
  at(rotated.transform, '-1', '3', '270')
  at(world(rotated, second), '-1', '2.5', '270')
  for (const next of [moved, rotated]) {
    expect(next.layers).toBe(old.layers)
    expect(next.common).toBe(old.common)
    expect(next.transform).not.toBe(old.transform)
  }
  const shifted = a.setPadstackLayerLocalPosition(rotated, second, p('2'))
  const turned = a.setPadstackLayerLocalRotation(shifted, second, d('90'))
  at(world(turned, second), '-1', '1')
  const primary = a.setPadstackLayerLocalRotation(turned, first, d('180'))
  at(world(primary, first), '-1', '3', '90')
  for (const [before, after, index] of [[rotated, shifted, 1], [shifted, turned, 1], [turned, primary, 0]] as const) {
    expect(after.transform).toBe(before.transform)
    expect(after.common).toBe(before.common)
    expect(after.layers).not.toBe(before.layers)
    expect(after.layers[index]).not.toBe(before.layers[index])
    expect(after.layers[index].placedShape.shape).toBe(before.layers[index].placedShape.shape)
    expect(after.layers[1 - index]).toBe(before.layers[1 - index])
    a.assertLand(before)
    a.assertPadstackLayer(after.layers[index])
    expect(Object.isFrozen(after.layers)).toBe(true)
  }
  at(world(old, second), '10.5', '20')
  expect(a.setPadstackLayerLocalPosition(turned, second, p('2.00'))).toBe(turned)
  expect(a.setPadstackLayerLocalRotation(turned, second, d('450'))).toBe(turned)
})

test('D-N03 D-N10 primary identity follows ID and fixed left edge', () => {
  const old = make()
  const sorted = a.setPadstackLayerType(a.reorderPadstackLayers(old, [second, first, third]), first, 'Internal')
  expect(sorted.primaryLayerId).toBe(first)
  expect(() => a.setPadstackLayerLocalPosition(sorted, first, p())).toThrow(RangeError)
  at(local(a.setPadstackLayerLocalPosition(sorted, second, p('1')), 0), '1', '0')
  const next = resize(sorted, first, size('6'), { x: 'left' })
  at(next.transform, '11', '20')
  at(local(next, 1), '0', '0')
  at(local(next, 0), '0.5', '0')
  at(world(next, second), '11.5', '20')
  expect(next.common).toBe(old.common)
  expect(next.layers[0]).toBe(sorted.layers[0])
  expect(next.layers[1]).not.toBe(sorted.layers[1])
  for (const value of [next, sorted]) expect(a.getPadstackLayerWorldBounds(value, first).minX.equals(d('8'))).toBe(true)
})

test('D-N04 primary 30 + 60 rotates the raw offset once', () => {
  const old = make(t('10', '20', '30'), t(), t('0', '0', '60'))
  const next = resize(old, first, size('6'), { x: 'left' })
  at(next.transform, '10', '21', '30')
  at(local(next, 0), '0', '0', '60')
  at(world(next, first), '10', '21', '90')
})

test('D-N05 secondary double rotation, two anchors, shrink and grow', () => {
  const old = make(t('10', '20', '90'), t('1', '2', '90'))
  const next = resize(old, second, size('6', '2'), { x: 'left', y: 'top' })
  at(local(next, 1), '0', '3', '90')
  at(world(old, second), '8', '21', '180')
  at(world(next, second), '7', '20', '180')
  expect(next.transform).toBe(old.transform)
  expect(next.layers[0]).toBe(old.layers[0])
  expect(next.layers[2]).toBe(extra)
  expect(next.common).toBe(old.common)
  const general = make(t('0', '0', '30'), t('0', '0', '30'))
  const grown = resize(general, second, size('8'), { x: 'left' })
  near(local(grown, 1).position.x, root3)
  near(local(grown, 1).position.y, '1')
  near(world(grown, second).position.x, '1')
  near(world(grown, second).position.y, root3)
})

test('D14–16 complete dimensions, centered resize and orientation locks', () => {
  const old = make()
  for (const anchor of [undefined, {}, { x: undefined, y: undefined }]) {
    const next = resize(old, first, size('8'), anchor)
    expect(next.transform).toBe(old.transform)
    expect(next.layers[1]).toBe(old.layers[1])
    expect(next.layers[0]).not.toBe(old.layers[0])
    expect(resize(next, first, size('8'), { x: 'right' })).toBe(next)
  }
  expect(() => resize(old, first, { radius: d('2') })).toThrow(TypeError)
  const enlarged = resize(old, third, { radius: d('2') })
  expect(a.getPadstackLayerWorldBounds(enlarged, third).maxX.equals(d('12'))).toBe(true)
  for (const [start, end] of [[size('6'), size('4', '6')], [size('4', '6'), size('6')]]) {
    const value = make(t(), t(), t(), g.createOblong(start))
    expect(() => resize(value, first, end)).toThrow(RangeError)
    expect(resize(value, first, { width: start.width.add(d('1')), height: start.height })).not.toBe(value)
  }
  for (const direction of ['top', 'right', 'bottom', 'left'] as const) {
    const value = make(t(), t(), t(), g.createDShape({ ...size('4'), direction }))
    const next = resize(value, first, { ...size('6', '6'), direction })
    expect(next).not.toBe(value)
    expect(() => resize(next, first, { ...size('6', '6'), direction: direction === 'top' ? 'left' : 'top' })).toThrow(RangeError)
  }
})

test('D-N06 guards reject local, composed and final world loss before locks', () => {
  const old = make(t('1e39'), t())
  const snapshot = JSON.stringify(old)
  const tiny = size('4.02')
  expect(() => resize(old, first, tiny, { x: 'left' })).toThrow(RangeError)
  expect(() => a.setPadstackLayerLocalPosition(old, second, p('0.01'))).toThrow(RangeError)
  expect(() => resize(make(t(), t('1e39')), second, tiny, { x: 'left' })).toThrow(RangeError)
  expect(() => a.setLandPosition(make(), p('1e39'))).toThrow(RangeError)
  const unsafe = make(t('1e39'), t('0.01'))
  expect(() => world(unsafe, second)).toThrow(RangeError)
  expect(() => a.setPadstackLayerLocalRotation(unsafe, second, d('90'))).toThrow(RangeError)
  expect(a.setLandPosition(unsafe, p('1e39'))).toBe(unsafe)
  expect(() => a.setLandRotation(make(t('1e39'), t('0', '0.01')), d('90'))).toThrow(RangeError)
  // Both large projected offsets individually survive the relative guard.
  // The small difference between them is lost at the parent scale.
  const large = make(t('1e39', '0', '30'), t('1e25'))
  // Independent factory snapshots still expose the projection loss.
  const shifted = make(t('1e39', '0', '30'), t('10000000000000000000000000.01'))
  expect(world(large, second).position.x.equals(world(shifted, second).position.x)).toBe(true)
  const destination = local(shifted, 1).position
  for (const source of [large, a.setPadstackLayerLocked(large, second, true), a.setObjectLocked(large, true)]) {
    const { layers, transform } = source
    const layer = layers[1]
    const placement = layer.placedShape
    const { shape, transform: original } = placement
    expect(() => a.setPadstackLayerLocalPosition(source, second, destination))
      .toThrow('Lost anchor displacement precision')
    expect(source.transform).toBe(transform)
    expect(source.layers).toBe(layers)
    expect(source.layers[1]).toBe(layer)
    expect(layer.placedShape).toBe(placement)
    expect(placement.shape).toBe(shape)
    expect(placement.transform).toBe(original)
    at(original, '1e25', '0')
    a.assertLand(source)
  }
  expect(() => resize(a.setObjectLocked(large, true), second, tiny, { x: 'left' }))
    .toThrow('Lost anchor displacement precision')
  expect(JSON.stringify(old)).toBe(snapshot)
  a.assertLand(old)
})

test('D-N07 diagonal cancellation and single-axis counterexample', () => {
  const diagonal = g.composeTransforms(t('1', '0', '45'), t('1', '1'))
  near(diagonal.position.x, '1')
  near(diagonal.position.y, root2)
  expect(() => g.composeTransforms(t('1', '0', '90.' + '0'.repeat(48) + '1'), t('1'))).toThrow(RangeError)
  expect(() => g.composeTransforms(t('1e39', '0', '30'), t('2'))).toThrow(RangeError)
})

test('D-N08 D-N09 locked circles, exact no-op and hidden children', () => {
  const circleLand = a.setPadstackLayerLocked(make(t(), t(), t(), circle), first, true)
  expect(() => a.setLandRotation(circleLand, d('90'))).toThrow(RangeError)
  const old = a.setPadstackLayerVisible(make(), second, false)
  expect(a.setPadstackLayerLocalPosition(old, second, p('1'))).not.toBe(old)
  const protectedLand = a.setPadstackLayerLocked(old, second, true)
  expect(a.setLandRotation(protectedLand, d('360'))).toBe(protectedLand)
  expect(a.setLandPosition(protectedLand, p('10', '20'))).toBe(protectedLand)
  expect(() => a.setLandPosition(protectedLand, p())).toThrow(RangeError)
  expect(() => resize(protectedLand, first, size('6'), { x: 'left' })).toThrow(RangeError)
  expect(resize(protectedLand, first, size('6')).transform).toBe(old.transform)
  expect(a.setPadstackLayerLocalRotation(protectedLand, first, d('30'))).not.toBe(protectedLand)
  expect(resize(protectedLand, third, { radius: d('2') }, { x: 'right' })).not.toBe(protectedLand)
  const parent = a.setObjectLocked(old, true)
  expect(() => a.setLandRotation(parent, d('360'))).toThrow(RangeError)
  expect(() => a.setLandPosition(parent, p('10', '20'))).toThrow(RangeError)
  expect(() => a.setPadstackLayerLocalPosition(parent, first, p())).toThrow('primary layer')
  for (const land of [parent, protectedLand]) {
    for (const x of ['0.5', '1']) expect(() => a.setPadstackLayerLocalPosition(land, second, p(x))).toThrow(RangeError)
    for (const r of ['0', '90']) expect(() => a.setPadstackLayerLocalRotation(land, second, d(r))).toThrow(RangeError)
    for (const w of ['4', '6']) expect(() => resize(land, second, size(w))).toThrow(RangeError)
  }
})

test('D36 projection equality cannot hide a real parent edit', () => {
  const old = make(t('0', '0', '30'), t('1e39'))
  const next = a.setLandPosition(old, p('0.01'))
  expect(next).not.toBe(old)
  expect(g.pointsEqual(world(old, second).position, world(next, second).position)).toBe(true)
  expect(() => a.setLandPosition(a.setPadstackLayerLocked(old, second, true), p('0.01'))).toThrow(RangeError)
})

test('D30–32 provenance first, normalized ID lookup, no standard geometry bypass', () => {
  const old = make()
  for (const land of [{ ...old }, Object.freeze({ ...old }), JSON.parse(JSON.stringify(old))]) {
    for (const call of [
      () => world(land, first), () => a.getLandWorldBounds(land),
      () => a.getPadstackLayerWorldComponents(land, first), () => a.getPadstackLayerWorldBounds(land, first),
      () => a.setLandPosition(land, p()), () => a.setLandRotation(land, d('0')),
      () => a.setPadstackLayerLocalPosition(land, first, p()),
      () => a.setPadstackLayerLocalRotation(land, second, d('0')), () => resize(land, first, size('4')),
    ]) expect(call).toThrow(TypeError)
  }
  for (const query of [world, a.getPadstackLayerWorldBounds, a.getPadstackLayerWorldComponents]) {
    expect(() => query(old, id('9'))).toThrow(RangeError)
    expect(() => query(old, 'bad' as PadstackLayerId)).toThrow(TypeError)
  }
  expect(() => resize(old, id('9'), size('4'))).toThrow(RangeError)
  expect(() => a.setObjectPosition(old as never, p())).toThrow(TypeError)
  expect(() => a.setObjectRotation(old as never, d('0'))).toThrow(TypeError)
  expect(() => a.resizeObject(old as never, size('4'))).toThrow(TypeError)
})

test('D31 strict descriptor snapshots never read caller fields', () => {
  const old = make()
  const trap = () => { throw new Error('field read') }
  const point = { ...p('5') }
  const sizes = size('6')
  const axes = { x: 'left' } as const
  for (const [input, key, call] of [
    [point, 'x', (v: never) => a.setLandPosition(old, v)],
    [point, 'x', (v: never) => a.setPadstackLayerLocalPosition(old, second, v)],
    [sizes, 'width', (v: never) => resize(old, first, v)],
    [axes, 'x', (v: never) => resize(old, first, sizes, v)],
  ] as const) {
    for (const invalid of [
      null, { ...input, extra: undefined }, { ...input, [Symbol()]: true }, Object.create(input),
      Object.defineProperty({ ...input }, key, { get: trap }),
      Object.defineProperty({ ...input }, key, { set: trap }),
      Object.defineProperty({ ...input }, key, { enumerable: false }),
    ]) expect(() => call(invalid as never)).toThrow(TypeError)
    expect(call(new Proxy(input, { get: trap }) as never)).not.toBe(old)
    expect(Object.isFrozen(input)).toBe(false)
  }
  expect(() => resize(old, first, { width: d('1') } as never)).toThrow(TypeError)
  expect(() => resize(old, first, sizes, { y: 'right' } as never)).toThrow(TypeError)
  expect(() => a.setLandRotation(old, 90 as never)).toThrow(TypeError)
})

test('D35 zero expected X rejects extra world drift on a single-axis move', () => {
  // Composite angle 90 degrees: the true X coordinate stays sqrt(3)/2.
  // Storing the intermediate local center changes the projected X by -1e-40.
  const land = make(t('0', '0', '30'), t('1', '0', '60'))
  expect(() => resize(land, second, size('6'), { x: 'left' })).toThrow('Inexact shape dimension or displacement')
  at(local(land, 1), '1', '0', '60')
})

test('D25 validates other centers before registering a compensated parent', () => {
  // Parent starts at zero. Moving it by one loses the tiny secondary offset.
  const land = make(t(), t('1e-50'))
  expect(() => resize(land, first, size('6'), { x: 'left' })).toThrow(RangeError)
  at(world(land, second), '1e-50', '0')
  expect(resize(land, first, size('6')).transform).toBe(land.transform)
})

test('R1 cardinal and general local translations ignore the layer angle', () => {
  const axis = make(t('10', '20', '90'), t('1', '2', '45'))
  const moved = a.setPadstackLayerLocalPosition(axis, second, p('4', '-1'))
  at(world(axis, second), '8', '21', '135')
  at(world(moved, second), '11', '24', '135')
  const old = make(t('10', '20', '30'), t('-1', '2', '60'))
  const next = a.setPadstackLayerLocalPosition(old, second, p('1', '2'))
  const before = world(old, second)
  const after = world(next, second)
  near(after.position.x.subtract(before.position.x), root3)
  near(after.position.y.subtract(before.position.y), '1')
  expect(a.setPadstackLayerLocalPosition(next, second, p('1', '2'))).toBe(next)
})

test('R1 reject rounded local differences even with an identity parent', () => {
  const old = make(t(), t('1e40'))
  expect(() => a.setPadstackLayerLocalPosition(old, second, p('0.01'))).toThrow(RangeError)
  expect(() => a.setPadstackLayerLocalPosition(make(t(), t('0', '1e40')), second, p('0', '0.01')))
    .toThrow(RangeError)
})

test('R1 cancellation applies to the delta only, never a single-axis edit', () => {
  const old = make(t('1', '0', '45'), t('1', '1'))
  const next = a.setPadstackLayerLocalPosition(old, second, p('2', '2'))
  const start = world(old, second).position
  const end = world(next, second).position
  near(end.x.subtract(start.x), '0')
  near(end.y.subtract(start.y), root2)
  // The next diagonal step recovers 1e-39 in X, visible at the delta scale of one.
  expect(() => a.setPadstackLayerLocalPosition(next, second, p('3', '3'))).toThrow(RangeError)
  const almost = make(t('1', '0', '90.' + '0'.repeat(48) + '1'), t('1', '2'))
  expect(() => a.setPadstackLayerLocalPosition(almost, second, p('2', '2')))
    .toThrow('Lost anchor displacement precision')
})

test('R1 rotations can change formal angles without translating centers', () => {
  const old = make(t(), t())
  const rotated = a.setLandRotation(old, d('30'))
  const turned = a.setPadstackLayerLocalRotation(rotated, second, d('60'))
  at(world(rotated, second), '0', '0', '30')
  at(world(turned, second), '0', '0', '90')
})
