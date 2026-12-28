import { expect, test } from 'vitest'
import { decimal as d, type DecimalValue } from '@cp-web/shared'
import { point2D, vector2D, lineComponent, type LineComponent } from '@cp-web/domain-model'
import * as g from '@cp-web/geometry-core'

const point = (x: string, y = '0') => point2D(d(x), d(y))
const origin = point('0')
const one = d('1')
const zero = d('0')
const unit = vector2D(one, zero)
const arc = g.createArc(origin, one, zero, d('90'))
const t = g.transform2D(origin, zero)
const badLine: LineComponent = Object.freeze({ kind: 'line', start: origin, end: origin })
const badBox = { minX: one, minY: zero, maxX: zero, maxY: one }
const fake = {} as DecimalValue

test('001 even frozen structural lines must have distinct endpoints', () => {
  for (const op of [g.lineLength, g.lineVector, g.lineMidpoint, g.lineBounds, g.lineAngle]) {
    expect(() => op(badLine)).toThrow(RangeError)
  }
  expect(() => g.transformLine(badLine, t)).toThrow(RangeError)
  expect(() => g.worldBounds(badLine, t)).toThrow(RangeError)
})

test.each([
  { radius: d('-2') }, { radius: zero }, { sweepAngle: zero }, { sweepAngle: d('-361') },
  { startAngle: d('360') }, { startAngle: d('-1') },
])('001 reject invalid arc fields %j before deriving geometry', patch => {
  const bad = { ...arc, ...patch }
  for (const op of [g.arcLength, g.arcStartPoint, g.arcEndPoint, g.arcBounds, g.arcEndAngle,
    g.arcDirection, g.isFullCircle]) expect(() => op(bad)).toThrow(RangeError)
  expect(() => g.arcContainsAngle(bad, zero)).toThrow(RangeError)
  expect(() => g.transformArc(bad, t)).toThrow(RangeError)
  expect(() => g.worldBounds(bad, t)).toThrow(RangeError)
})

test('001 inverted bounds cannot be measured or hidden by union', () => {
  for (const op of [g.width, g.height, g.boundsCenter]) expect(() => op(badBox)).toThrow(RangeError)
  expect(() => g.union(g.boundingBox(zero, zero, one, one), badBox)).toThrow(RangeError)
})

test('001 stored transform direction must already be canonical', () => {
  const invalid = { position: origin, rotation: d('360') }
  for (const op of [g.localToWorld, g.worldToLocal]) expect(() => op(origin, invalid)).toThrow(RangeError)
  for (const op of [g.vectorToWorld, g.vectorToLocal]) expect(() => op(unit, invalid)).toThrow(RangeError)
  expect(() => g.transformArc(arc, invalid)).toThrow(RangeError)
})

test('004 validate unused fields, kinds and numeric instances', () => {
  expect(() => g.vectorToWorld(unit, { ...t, position: { ...origin, x: fake } })).toThrow(TypeError)
  expect(() => g.width({ ...badBox, minX: zero, minY: fake })).toThrow(TypeError)
  expect(() => g.arcDirection({ ...arc, radius: fake })).toThrow(TypeError)
  expect(() => g.lineLength({ ...lineComponent(origin, point('1')), kind: 'arc' } as unknown as LineComponent)).toThrow(TypeError)
  expect(() => g.arcLength({ ...arc, center: { ...origin, y: fake } })).toThrow(TypeError)
  expect(() => g.dot(unit, { ...unit, x: fake })).toThrow(TypeError)
  expect(() => g.scaleVector(unit, fake)).toThrow(TypeError)
  expect(() => g.arcContainsAngle({ ...arc, sweepAngle: d('-1') }, fake)).toThrow(TypeError)
})

test('002 preserve representable mean through all public paths', () => {
  const expected = d('5000000000000000000000000000000000000001')
  const a = point('1e40')
  const b = point('2')
  for (const m of [g.midpoint(a, b), g.lineMidpoint(lineComponent(a, b)),
    g.boundsCenter(g.boundingBox(b.x, zero, a.x, zero))]) expect(m.x.equals(expected)).toBe(true)
  expect(g.midpoint(point('-2'), point('-1e40')).x.equals(expected.negate())).toBe(true)
})

test('002 cancellation, equality and exponent limits', () => {
  const precise = point('1' + '0'.repeat(40) + '2')
  expect(g.midpoint(precise, precise).x.equals(precise.x)).toBe(true)
  expect(g.midpoint(precise, point('-1e41')).x.equals(one)).toBe(true)
  const min = point('1e-9000000000000000')
  expect(g.midpoint(min, point('3e-9000000000000000')).x.equals(d('2e-9000000000000000'))).toBe(true)
  expect(() => g.midpoint(min, origin)).toThrow(RangeError)
})

test('003 exact predicate distinguishes distances rounded to one', () => {
  const b = point('1', '1e-21')
  expect(g.distance(origin, b).equals(one)).toBe(true)
  expect(g.withinDistance(origin, b, one)).toBe(false)
  expect(g.withinDistance(origin, point('1.' + '0'.repeat(45) + '1'), one)).toBe(false)
  expect(g.withinDistance(origin, point('0.' + '9'.repeat(45)), one)).toBe(true)
  expect(g.withinDistance(origin, point('3', '4'), d('5'))).toBe(true)
})

test('003 squared terms beyond decimal exponent range', () => {
  const high = '9e9000000000000000'
  const low = '1e-9000000000000000'
  expect(g.withinDistance(origin, point(high, low), d(high))).toBe(false)
  expect(g.withinDistance(point(high), point('-' + high), d(high))).toBe(false)
  expect(g.withinDistance(origin, point(low), zero)).toBe(false)
  expect(g.withinDistance(origin, point(low), d(low))).toBe(true)
})

test('002 half-even and signed perturbations far below the last digit', () => {
  // (2 * 10^39 + 1) / 2 is exactly halfway between consecutive P40 integers.
  const odd = point('2' + '0'.repeat(38) + '1')
  const even = d('1e39')
  const next = d('1' + '0'.repeat(38) + '1')
  expect(g.midpoint(odd, origin).x.equals(even)).toBe(true)
  expect(g.midpoint(odd, point('1e-9000000000000000')).x.equals(next)).toBe(true)
  expect(g.midpoint(odd, point('-1e-9000000000000000')).x.equals(even)).toBe(true)
  expect(g.midpoint(point('3'), point('2e39')).x.equals(d('1' + '0'.repeat(38) + '2'))).toBe(true)
})

test('003 cancellation after translation must preserve tiny perpendicular displacement', () => {
  const a = point('1e40', '-1e40')
  const b = point('1' + '0'.repeat(39) + '1', '-1' + '0'.repeat(40) + '.' + '0'.repeat(20) + '1')
  expect(g.withinDistance(a, b, one)).toBe(false)
  expect(g.withinDistance(b, a, d('1.' + '0'.repeat(41) + '1'))).toBe(true)
})

test('002/003 bound coefficient expansion independently of exponent size', () => {
  const oversized = point('1.' + '1'.repeat(10000))
  expect(() => g.midpoint(oversized, point('1'))).toThrow(RangeError)
  expect(() => g.withinDistance(oversized, origin, one)).toThrow(RangeError)
  expect(g.withinDistance(oversized, oversized, zero)).toBe(true)
})

test('004 snapshot structural coordinates once and reject forged kinds', () => {
  let reads = 0
  const input = { ...origin, get x() { return ++reads === 1 ? one : zero } }
  expect(g.distance(input, origin).equals(one)).toBe(true)
  expect(reads).toBe(1)
  // @ts-expect-error untrusted JavaScript can supply an incorrect discriminator
  expect(() => g.arcLength({ ...arc, kind: 'line' })).toThrow(TypeError)
  // @ts-expect-error vectors still require a valid transform position
  expect(() => g.vectorToLocal(unit, { ...t, position: unit })).toThrow(TypeError)
  expect(() => g.localToWorld(origin, { ...t, rotation: fake })).toThrow(TypeError)
  expect(() => g.withinDistance(origin, { ...origin, y: fake }, one)).toThrow(TypeError)
  expect(() => g.divideVector(unit, fake)).toThrow(TypeError)
  expect(Object.isFrozen(g.transformArc({ ...arc }, { ...t }))).toBe(true)
})
