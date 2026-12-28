import { expect, test } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import { point2D } from '@cp-web/domain-model'
import * as g from '@cp-web/geometry-core'

const size = (w: string, h: string) => ({ width: d(w), height: d(h) })
const square = g.createRectangle(size('4', '4'))
const transform = (x: string, y: string, angle: string) => g.transform2D(point2D(d(x), d(y)), d(angle))

test.each([
  ['partial X', '1e39', '0', '30', 'left'],
  ['partial negative X', '-1e39', '0', '30', 'right'],
  ['partial Y', '0', '1e39', '60', 'left'],
  ['absorbed X', '1e60', '0', '30', 'left'],
] as const)('SHP-T79–80 reject %s and preserve the full placement', (_, x, y, angle, side) => {
  const old = g.placeShape(square, transform(x, y, angle))
  const snapshot = JSON.stringify(old)
  expect(() => g.resizeShape(old, size('8', '4'), { x: side })).toThrow(RangeError)
  expect(JSON.stringify(old)).toBe(snapshot)
  expect(g.resizeShape(old, size('4', '4'), { x: side })).toBe(old)
})

// Analytic projections of local (2,0), (-2,0), (1,1), and (1,-1).
// Absolute error is test-only for these small coordinates.
const root3 = '1.73205080756887729352744634150587236694280525381'
const root2 = '1.41421356237309504880168872420969807856967187538'

function expectShift(before: g.Transform2D, after: g.Transform2D, x: string, y: string) {
  for (const [axis, expected] of [['x', x], ['y', y]] as const) {
    const error = after.position[axis].subtract(before.position[axis]).subtract(d(expected)).abs()
    expect(error.compare(d('1e-37'))).toBeLessThanOrEqual(0)
  }
  expect(after.rotation.equals(before.rotation)).toBe(true)
}

test('SHP-T66 ordinary positive and negative shifts retain the rotated displacement', () => {
  const old = g.placeShape(square, transform('12', '-7', '30'))
  const left = g.resizeShape(old, size('8', '4'), { x: 'left' })
  const right = g.resizeShape(old, size('8', '4'), { x: 'right' })
  expectShift(old.transform, left.transform, root3, '1')
  expectShift(old.transform, right.transform, '-' + root3, '-1')
  expect(g.resizeShape(left, size('8.00', '4'), { x: 'left' })).toBe(left)
})

test('SHP-T66 circle diameter change with two local anchors at 45 degrees', () => {
  const old = g.placeShape(g.createCircle({ radius: d('2') }), transform('-8', '5', '45'))
  const next = g.resizeShape(old, { radius: d('3') }, { x: 'left', y: 'bottom' })
  expectShift(old.transform, next.transform, '0', root2)
})

test('SHP-T66 oblong shrinks on both axes at 45 degrees', () => {
  const old = g.placeShape(g.createOblong(size('10', '6')), transform('7', '-5', '45'))
  const next = g.resizeShape(old, size('8', '4'), { x: 'right', y: 'bottom' })
  expectShift(old.transform, next.transform, root2, '0')
})

test('SHP-T66 DShape negative offset at negative rotation', () => {
  const old = g.placeShape(g.createDShape({ ...size('8', '6'), direction: 'right' }), transform('-12', '7', '-30'))
  const next = g.resizeShape(old, { ...size('6', '6'), direction: 'right' }, { x: 'left' })
  expectShift(old.transform, next.transform, '-0.866025403784438646763723170752936183471402626905', '0.5')
})

test('SHP-T79 reject a nonzero rounded displacement even when many leading digits survive', () => {
  const old = g.placeShape(square, transform('1e30', '-3', '30'))
  expect(() => g.resizeShape(old, size('8', '4'), { x: 'left' })).toThrow(RangeError)
})

test('SHP-T80 guard is independent of units and allows exact moves at large positions', () => {
  for (const exponent of ['-5000', '+5000']) {
    const unit = 'e' + exponent
    const shape = g.createRectangle(size('4' + unit, '4' + unit))
    const position = d('1e39').multiply(d('1' + unit))
    const old = g.placeShape(shape, transform(String(position), '0', '30'))
    expect(() => g.resizeShape(old, size('8' + unit, '4' + unit), { x: 'left' })).toThrow(RangeError)
    // Local (0,-2) projects to (1,-sqrt(3)). X is exactly representable.
    const moved = g.resizeShape(old, size('4' + unit, '8' + unit), { y: 'top' })
    expect(moved.transform.position.x.subtract(position).equals(d('1' + unit))).toBe(true)
    expect(moved.transform.position.y.equals(d('-1.732050807568877293527446341505872366943' + unit))).toBe(true)
  }
})

test('SHP-T79 a diagonal cancellation does not exempt the other component from validation', () => {
  const old = g.placeShape(square, transform('5', '1e39', '45'))
  const before = JSON.stringify(old)
  // (1,1) rotates to (0,sqrt(2)). At this Y scale the stored increment would be 1.
  expect(() => g.resizeShape(old, size('6', '6'), { x: 'left', y: 'bottom' })).toThrow(RangeError)
  expect(JSON.stringify(old)).toBe(before)
})

test('SHP-T80 small single-axis projections are not diagonal cancellation', () => {
  const old = g.placeShape(square, transform('1', '0', '90.' + '0'.repeat(48) + '1'))
  expect(() => g.resizeShape(old, size('6', '4'), { x: 'left' })).toThrow(RangeError)
})
