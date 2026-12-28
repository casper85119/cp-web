import { expect, test } from 'vitest'
import { decimal as d, type DecimalValue as D } from '@cp-web/shared'
import { point2D, vector2D, lineComponent as line, arcComponent } from '@cp-web/domain-model'
import * as g from '@cp-web/geometry-core'

const p = (x: string, y: string) => point2D(d(x), d(y))
const v = (x: string, y: string) => vector2D(d(x), d(y))
const origin = p('0', '0')
const a = p('1', '2')
const b = p('4', '6')
const u = v('3', '4')
const zero = v('0', '0')
const arc = (start: string, sweep: string, center = origin) => g.createArc(center, d('2'), d(start), d(sweep))
const transform = (rotation: string, position = origin) => g.transform2D(position, d(rotation))
const xy = (value: typeof origin | typeof u) => [String(value.x), String(value.y)]
const box = (value: g.BoundingBox2D) => [value.minX, value.minY, value.maxX, value.maxY].map(String)
const near = (value: D, reference: string) =>
  expect(value.subtract(d(reference)).abs().compare(d('1e-37'))).toBeLessThanOrEqual(0)

test('T01–03, 28–32 point and vector algebra', () => {
  expect(String(g.distance(a, b))).toBe('5')
  expect(String(g.vectorLength(u))).toBe('5')
  expect(xy(g.normalizeVector(u))).toEqual(['0.6', '0.8'])
  expect(xy(g.subtractPoints(b, a))).toEqual(['3', '4'])
  expect(g.pointsEqual(g.addVector(a, u), b)).toBe(true)
  expect(g.pointsEqual(g.subtractVector(b, u), a)).toBe(true)
  const w = v('1', '2')
  expect(String(g.dot(w, u))).toBe('11')
  expect(String(g.cross(w, u))).toBe('-2')
  expect(xy(g.midpoint(p('-2', '4'), p('4', '-2')))).toEqual(['1', '1'])
  expect(xy(g.addVectors(u, w))).toEqual(['4', '6'])
  expect(xy(g.subtractVectors(w, u))).toEqual(['-2', '-2'])
  expect(xy(g.scaleVector(u, d('-2')))).toEqual(['-6', '-8'])
  expect(xy(g.divideVector(u, d('2')))).toEqual(['1.5', '2'])
  expect(Object.isFrozen(g.normalizeVector(u))).toBe(true)
  expect(xy(u)).toEqual(['3', '4'])
})

test('T04, 33–35 zero components and tiny vectors', () => {
  expect(() => g.normalizeVector(zero)).toThrow(RangeError)
  expect(() => g.directionAngle(zero)).toThrow(RangeError)
  expect(() => g.divideVector(u, d('0'))).toThrow(RangeError)
  expect(xy(g.normalizeVector(v('1e-100', '0')))).toEqual(['1', '0'])
  expect(xy(g.addVectors(zero, u))).toEqual(['3', '4'])
  expect(xy(g.subtractVectors(zero, u))).toEqual(['-3', '-4'])
  for (const n of [g.vectorLength(zero), g.dot(zero, u), g.cross(u, zero)]) expect(String(n)).toBe('0')
})

test('T05–06, 19–20, 36–38, 54 line displacement and degenerate bounds', () => {
  const l = line(origin, p('3', '4'))
  expect(Object.isFrozen(l)).toBe(true)
  expect(String(g.lineLength(l))).toBe('5')
  expect(xy(g.lineVector(l))).toEqual(['3', '4'])
  expect(xy(g.lineMidpoint(l))).toEqual(['1.5', '2'])
  expect(() => line(origin, p('-0', '0'))).toThrow(RangeError)
  const left = line(l.end, p('0', '4'))
  const down = line(left.end, origin)
  expect(String(g.lineAngle(left))).toBe('180')
  expect(String(g.lineAngle(down))).toBe('270')
  expect(String(g.height(g.lineBounds(left)))).toBe('0')
  expect(String(g.width(g.lineBounds(down)))).toBe('0')
  expect(String(g.lineLength(line(origin, p('1e-100', '0'))))).toBe('1e-100')
})

test.each([
  ['0', '0'], ['-0', '0'], ['360', '0'], ['-360', '0'], ['-90', '270'], ['450', '90'],
  ['-450', '270'], ['720.25', '0.25'], ['-0.25', '359.75'],
])('T10–11, 40–41 normalize %s', (input, output) => {
  expect(String(g.normalizeAngle(d(input)))).toBe(output)
})

test.each([
  ['0', '0', '1'], ['90', '1', '0'], ['180', '0', '-1'], ['270', '-1', '0'],
])('T39, 42 axis %s', (angle, s, c) => {
  const { sin, cos } = g.sinCos(d(angle))
  expect([String(sin), String(cos)]).toEqual([s, c])
  expect(String(g.directionAngle(v(c, s)))).toBe(angle)
})

test('T25, 42–43 direction quadrants and exact reduction before trig', () => {
  for (const [x, y, angle] of [['1', '1', '45'], ['-1', '1', '135'], ['-1', '-1', '225'], ['1', '-1', '315']]) {
    expect(g.directionAngle(v(x, y)).subtract(d(angle)).abs().compare(d('1e-36'))).toBeLessThanOrEqual(0)
  }
  const close = '90.' + '0'.repeat(50) + '1'
  expect(String(g.normalizeAngle(d(close)))).toBe(close)
  expect(g.sinCos(d(close)).cos.compare(d('0'))).toBe(-1)
  near(g.sinCos(d('30')).sin, '0.5')
  // sqrt(3)/2
  near(g.sinCos(d('30')).cos, '0.86602540378443864676372317075293618347140262690519')
})

test('T12–13, 15, 44–45, 51 validate original values', () => {
  for (const r of ['0', '-1']) expect(() => g.createArc(a, d(r), d('0'), d('90'))).toThrow(RangeError)
  const over = '360.' + '0'.repeat(50) + '1'
  for (const s of ['0', '361', '-361', over, '-' + over]) expect(() => arc('0', s)).toThrow(RangeError)
  expect(() => arcComponent(a, d('1'), d('360'), d('1'))).toThrow(RangeError)
})

test.each(['360', '-360'])('T14, 18, 48, 50, 61 full turn %s', sweep => {
  for (const start of ['0', '37', '-90']) {
    const c = arc(start, sweep)
    expect(g.isFullCircle(c)).toBe(true)
    expect(g.arcContainsAngle(c, d('171'))).toBe(true)
    expect(g.pointsEqual(g.arcStartPoint(c), g.arcEndPoint(c))).toBe(true)
    expect(box(g.arcBounds(c))).toEqual(['-2', '-2', '2', '2'])
    near(g.arcLength(c), '12.5663706143591729538505735331180115367886775975')
    const moved = g.transformArc(c, transform('-90', a))
    expect(moved.sweepAngle).toBe(c.sweepAngle)
    expect(moved.radius).toBe(c.radius)
    expect(xy(moved.center)).toEqual(['1', '2'])
  }
})

test('T16, 46–47, 49 crossing zero both ways, inclusive boundaries', () => {
  for (const [start, sweep, end, dir] of [['350', '30', '20', 'CCW'], ['10', '-30', '340', 'CW']]) {
    const c = arc(start, sweep)
    expect(g.arcDirection(c)).toBe(dir)
    expect(String(g.arcEndAngle(c))).toBe(end)
    expect(String(g.arcBounds(c).maxX)).toBe('2')
    for (const angle of [start, end, '360']) expect(g.arcContainsAngle(c, d(angle))).toBe(true)
    expect(g.arcContainsAngle(c, d('180'))).toBe(false)
  }
  const c = arc('270', '180', p('-3', '-4'))
  expect(xy(g.arcStartPoint(c))).toEqual(['-3', '-6'])
  expect(xy(g.arcEndPoint(c))).toEqual(['-3', '-2'])
  expect(box(g.arcBounds(c))).toEqual(['-3', '-6', '-1', '-2'])
  for (const s of ['90', '-90']) near(g.arcLength(arc('0', s)), '3.1415926535897932384626433832795028841971693993751')
})

test('T52 exact extremely short sweeps and excluded axes', () => {
  const c = arc('90', '1e-51')
  expect(String(g.arcEndAngle(c))).toBe('90.' + '0'.repeat(50) + '1')
  expect(g.arcContainsAngle(c, g.arcEndAngle(c))).toBe(true)
  expect(g.arcContainsAngle(c, d('90.' + '0'.repeat(50) + '2'))).toBe(false)
  expect(g.arcContainsAngle(arc('0', '89.' + '9'.repeat(51)), d('90'))).toBe(false)
  expect(g.arcContainsAngle(arc('90.' + '0'.repeat(50) + '2', '-1e-51'), d('90'))).toBe(false)
  expect(g.arcLength(c).compare(d('0'))).toBe(1)
  for (const s of ['270', '-270']) expect(g.arcContainsAngle(arc('0', s), d('180'))).toBe(true)
})

test('T17, 26, 53, 55–58 analytic local and world bounds', () => {
  const c = arc('0', '180')
  const local = g.arcBounds(c)
  expect(Object.isFrozen(local)).toBe(true)
  expect(box(local)).toEqual(['-2', '0', '2', '2'])
  expect(xy(g.boundsCenter(local))).toEqual(['0', '1'])
  expect(box(g.union(local, g.lineBounds(line(p('-4', '-1'), b))))).toEqual(['-4', '-1', '4', '6'])
  expect(() => g.boundingBox(a.x, origin.y, origin.x, a.y)).toThrow(RangeError)
  expect(() => g.boundingBox(origin.x, a.y, a.x, origin.y)).toThrow(RangeError)
  // Rotating (-2, 2) gives x = -2 sqrt(2), outside the actual circle.
  const world = g.worldBounds(c, transform('45', a))
  expect(String(world.minX)).toBe('-1')
  expect(String(world.maxY)).toBe('4')
  near(world.maxX, '2.41421356237309504880168872420969807856967187538')
  near(world.minY, '0.58578643762690495119831127579030192143032812462')
})

test('T07–09, 22, 24, 59–63 exact rigid operations', () => {
  const q = p('2', '3')
  for (const [angle, x, y] of [['90', '-3', '2'], ['180', '-2', '-3'], ['360', '2', '3'], ['-90', '3', '-2']]) {
    const t = transform(angle)
    const world = g.localToWorld(q, t)
    expect(xy(world)).toEqual([x, y])
    expect(g.pointsEqual(g.worldToLocal(world, t), q)).toBe(true)
  }
  const t = transform('90', p('10', '20'))
  expect(Object.isFrozen(t)).toBe(true)
  expect(xy(g.localToWorld(q, t))).toEqual(['7', '22'])
  expect(xy(g.worldToLocal(p('7', '22'), t))).toEqual(['2', '3'])
  expect(xy(g.vectorToWorld(u, t))).toEqual(['-4', '3'])
  expect(xy(g.vectorToLocal(v('-4', '3'), t))).toEqual(['3', '4'])
  const l = g.transformLine(line(origin, q), t)
  expect(xy(l.start)).toEqual(['10', '20'])
  expect(xy(l.end)).toEqual(['7', '22'])
  const c = g.transformArc(arc('350', '-30', a), transform('30'))
  expect(String(c.startAngle)).toBe('20')
  expect(String(c.sweepAngle)).toBe('-30')
  expect(String(c.radius)).toBe('2')
  const precise = p('1.' + '7'.repeat(55), '-3')
  expect(g.pointsEqual(g.localToWorld(precise, transform('0')), precise)).toBe(true)
  expect(g.pointsEqual(g.worldToLocal(precise, transform('360')), precise)).toBe(true)
  expect(() => g.transformLine(line(origin, a), transform('0', p('1e60', '1e60')))).toThrow(RangeError)
})

test('T21, 23 general inverse with negative rotation and position', () => {
  const t = transform('-37', p('-10', '-20'))
  const q = g.worldToLocal(g.localToWorld(p('2', '3'), t), t)
  near(q.x, '2')
  near(q.y, '3')
})

test('T64–69 explicit distance and runtime types', () => {
  expect(g.pointsEqual(a, b)).toBe(false)
  expect(g.withinDistance(a, b, d('5'))).toBe(true)
  expect(g.withinDistance(a, b, d('4.99'))).toBe(false)
  expect(g.withinDistance(a, a, d('0'))).toBe(true)
  expect(g.withinDistance(origin, p('1e-9000000000000000', '0'), d('0'))).toBe(false)
  expect(() => g.withinDistance(a, b, d('-1'))).toThrow(RangeError)
  expect(() => g.withinDistance(a, b, '0' as unknown as D)).toThrow(TypeError)
  expect(() => line({ ...a, x: {} as D }, b)).toThrow(TypeError)
  // @ts-expect-error distinct coordinate kinds
  expect(() => g.distance(u, b)).toThrow(TypeError)
  // @ts-expect-error reject a vector center
  expect(() => g.createArc(u, a.x, a.x, a.y)).toThrow(TypeError)
})

test('T70 avoid intermediate square overflow and underflow, reject unsafe results', () => {
  for (const exponent of ['+9000000000000000', '-9000000000000000']) {
    const w = v('3e' + exponent, '4e' + exponent)
    expect(String(g.vectorLength(w))).toBe('5e' + exponent)
    expect(xy(g.normalizeVector(w))).toEqual(['0.6', '0.8'])
    expect(() => g.normalizeAngle(w.x)).toThrow(RangeError)
  }
  const huge = v('9e9000000000000000', '9e9000000000000000')
  expect(() => g.vectorLength(huge)).toThrow(RangeError)
  expect(() => g.divideVector(v('1e-9000000000000000', '0'), d('2'))).toThrow(RangeError)
  expect(() => g.normalizeAngle(d('1.' + '1'.repeat(10001)))).toThrow(RangeError)
})

test('T70 very different scales and overflowing midpoint sum', () => {
  const high = '9.9e9000000000000000'
  expect(String(g.vectorLength(v(high, '0.1')))).toBe('9.9e+9000000000000000')
  const center = g.midpoint(p(high, high), p('2e8999999999999999', '-' + high))
  expect(xy(center)).toEqual(['5.05e+9000000000000000', '0'])
})

test('canonical data snapshots isolate mutable coordinate inputs', () => {
  const input = { ...a }
  const l = line(input, b)
  const c = arc('-90', '30', input)
  const t = transform('450', input)
  input.x = d('-5')
  expect(String(c.startAngle)).toBe('270')
  expect(String(t.rotation)).toBe('90')
  expect(Object.isFrozen(c)).toBe(true)
  for (const point of [l.start, c.center, t.position]) {
    expect(Object.isFrozen(point)).toBe(true)
    expect(xy(point)).toEqual(['1', '2'])
  }
})
