import { expect, test } from 'vitest'
import { decimal as d, type DecimalValue as D } from '@cp-web/shared'
import { point2D, type DShapeDirection, type Point2D, type Shape } from '@cp-web/domain-model'
import * as g from '@cp-web/geometry-core'

const size = (w: string, h: string) => ({ width: d(w), height: d(h) })
const point = (x: string, y: string) => point2D(d(x), d(y))
const xy = (p: Point2D) => [p.x, p.y].map(String).join(',')
const origin = point('0', '0')
const place = (shape: Shape, rotation = '0', position = origin) =>
  g.placeShape(shape, g.transform2D(position, d(rotation)))
const box = (b: g.BoundingBox2D) => [b.minX, b.minY, b.maxX, b.maxY].map(String).join(',')
const rectangle = g.createRectangle(size('10', '6'))
const circle = g.createCircle({ radius: d('3') })
const horizontal = g.createOblong(size('10', '4'))
const vertical = g.createOblong(size('4', '10'))
const cap = (direction: DShapeDirection) => g.createDShape({ ...size('8', '6'), direction })
const signature = (s: Shape) => s.components.map(c => c.key + ':' + c.geometry.kind)
const near = (actual: D, expected: string) =>
  expect(actual.subtract(d(expected)).abs().compare(d('1e-37'))).toBeLessThanOrEqual(0)

// Expected CCW vertices are hand-derived tangent points, in bottom/right/top/left order.
// Each arc entry gives center x,y, radius and start direction.
const contours: [string, Shape, string, string, Record<string, string>][] = [
  ['T01', rectangle, '-5,-3,5,3', '-5,-3 5,-3 5,3 -5,3', {}],
  ['T05–06,22', horizontal, '-5,-2,5,2', '-3,-2 3,-2 3,2 -3,2', { right: '3,0,2,270', left: '-3,0,2,90' }],
  ['T23', vertical, '-2,-5,2,5', '-2,-3 2,-3 2,3 -2,3', { bottom: '0,-3,2,180', top: '0,3,2,0' }],
  ['T08–09,27', cap('right'), '-4,-3,4,3', '-4,-3 1,-3 1,3 -4,3', { right: '1,0,3,270' }],
  ['T28', cap('left'), '-4,-3,4,3', '-1,-3 4,-3 4,3 -1,3', { left: '-1,0,3,90' }],
  ['T29', cap('top'), '-4,-3,4,3', '-4,-3 4,-3 4,-1 -4,-1', { top: '0,-1,4,0' }],
  ['T30', cap('bottom'), '-4,-3,4,3', '-4,1 4,1 4,3 -4,3', { bottom: '0,1,4,180' }],
]

test.each(contours)('%s T11–12,34–35,58–60 exact local geometry', (_, shape, bounds, points, arcs) => {
  const components = g.localComponents(shape)
  expect(components.map(c => c.key)).toEqual(['bottom', 'right', 'top', 'left'])
  expect(box(g.localBounds(shape))).toBe(bounds)
  expect(xy(g.boundsCenter(g.localBounds(shape)))).toBe('0,0')
  const vertices = points.split(' ')
  components.forEach(({ key, geometry }, i) => {
    expect(geometry.kind).toBe(arcs[key] ? 'arc' : 'line')
    const start = geometry.kind === 'arc' ? g.arcStartPoint(geometry) : geometry.start
    const end = geometry.kind === 'arc' ? g.arcEndPoint(geometry) : geometry.end
    expect(xy(start)).toBe(vertices[i])
    expect(xy(end)).toBe(vertices[(i + 1) % 4])
    if (geometry.kind === 'arc') {
      expect([xy(geometry.center), geometry.radius, geometry.startAngle].join(',')).toBe(arcs[key])
      expect(String(geometry.sweepAngle)).toBe('180')
      for (const [j, p] of [[(i + 3) % 4, start], [(i + 1) % 4, end]] as const) {
        const line = components[j].geometry
        if (line.kind !== 'line') throw new Error('Expected tangent line')
        expect(String(g.dot(g.lineVector(line), g.subtractPoints(p, geometry.center)))).toBe('0')
      }
    } else if (shape.kind === 'oblong') expect(String(g.lineLength(geometry))).toBe('6')
    else if (shape.kind === 'dShape') {
      const horizontalCap = ['right', 'left'].includes(shape.parameters.direction)
      expect(String(g.lineLength(geometry))).toBe(horizontalCap ? (i % 2 ? '6' : '5') : (i % 2 ? '2' : '8'))
    }
  })
})

test('T03,11–12,60 circle has only a radius and one full positive turn', () => {
  expect(Object.keys(circle.parameters)).toEqual(['radius'])
  expect(signature(circle)).toEqual(['arc:arc'])
  const arc = circle.components[0].geometry
  if (arc.kind !== 'arc') throw new Error('Expected arc')
  expect([arc.radius, arc.startAngle, arc.sweepAngle].map(String)).toEqual(['3', '0', '360'])
  expect(xy(g.arcStartPoint(arc))).toBe('3,0')
  expect(xy(g.arcEndPoint(arc))).toBe('3,0')
  expect(box(g.localBounds(circle))).toBe('-3,-3,3,3')
  expect(xy(g.boundsCenter(g.localBounds(circle)))).toBe('0,0')
  expect(String(g.width(g.localBounds(circle)))).toBe('6')
})

test('T02,04,07,10,24,31–32 reject nonpositive and degenerate dimensions', () => {
  for (const n of ['0', '-1']) {
    expect(() => g.createCircle({ radius: d(n) })).toThrow(RangeError)
    for (const params of [size(n, '6'), size('6', n)]) {
      expect(() => g.createRectangle(params)).toThrow(RangeError)
      expect(() => g.createOblong(params)).toThrow(RangeError)
      expect(() => g.createDShape({ ...params, direction: 'right' })).toThrow(RangeError)
    }
  }
  expect(() => g.createOblong(size('4', '4'))).toThrow(RangeError)
  expect(() => g.createDShape({ ...size('3', '6'), direction: 'right' })).toThrow(RangeError)
  for (const h of ['3', '4']) expect(() => g.createDShape({ ...size('8', h), direction: 'top' })).toThrow(RangeError)
})

test('T17–18,25–26,49–53,69 compare final oblong dimensions and preserve keys', () => {
  for (const shape of [horizontal, vertical]) {
    const old = place(shape)
    const before = JSON.stringify(old)
    const rotated = g.withRotation(old, d('90'))
    expect(rotated.shape).toBe(shape)
    expect(g.oblongOrientation(shape)).toBe(shape === horizontal ? 'horizontal' : 'vertical')
    const next = g.resizeShape(old, shape === horizontal ? size('3', '2') : size('2', '3'), { x: 'left' })
    expect(signature(next.shape)).toEqual(signature(shape))
    expect(String(g.shapeWorldBounds(next).minX)).toBe(shape === horizontal ? '-5' : '-2')
    for (const params of [size('4', '4'), shape === horizontal ? size('2', '4') : size('10', '4'),
      shape === horizontal ? size('3', '8') : size('8', '3')]) {
      expect(() => g.resizeShape(old, params)).toThrow(RangeError)
    }
    expect(JSON.stringify(old)).toBe(before)
  }
})

test('T33,36–37,54–57,68 locked direction independent of rotation and aspect ratio', () => {
  const left = cap('left')
  const rotated = g.withRotation(place(left), d('450'))
  expect(rotated.shape).toBe(left)
  expect(left.parameters.direction).toBe('left')
  const arc = g.worldComponents(rotated)[3]
  expect(arc.key).toBe('left')
  if (arc.geometry.kind !== 'arc') throw new Error('Expected arc')
  expect(String(arc.geometry.startAngle)).toBe('180')
  expect(xy(arc.geometry.center)).toBe('0,-1')
  const old = place(cap('right'))
  const before = JSON.stringify(old)
  const next = g.resizeShape(old, { ...size('4', '6'), direction: 'right' }, { x: 'right' })
  expect(signature(next.shape)).toEqual(signature(old.shape))
  expect(next.shape.parameters).toMatchObject({ direction: 'right' })
  expect(box(g.shapeWorldBounds(next))).toBe('0,-3,4,3')
  for (const params of [size('8', '6'), size('9', '5')]) {
    expect(() => g.resizeShape(old, { ...params, direction: 'left' })).toThrow(RangeError)
  }
  expect(JSON.stringify(old)).toBe(before)
})

test('T20 rotated DShape extrema differ from rotated corners and position', () => {
  // At 45°, the two left corners project to -7/sqrt(2) on their extreme axes.
  // The right semicircle reaches 3 + 1/sqrt(2), less than 7/sqrt(2).
  const placed = place(cap('right'), '45')
  const bounds = g.shapeWorldBounds(placed)
  for (const n of [bounds.minX, bounds.minY]) near(n, '-4.949747468305832670805910534733943274994')
  for (const n of [bounds.maxX, bounds.maxY]) near(n, '3.707106781186547524400844362104849039285')
  expect(g.pointsEqual(g.boundsCenter(bounds), placed.transform.position)).toBe(false)
  expect(box(g.localBounds(placed.shape))).toBe('-4,-3,4,3')
})

test.each([
  ['T38', '-5', '2', 'left', '10', '4'],
  ['T39', '2', '5', 'top', '4', '10'],
  ['T40', '5', '5', 'right', '10', '10'],
  ['T44', '5', '2', 'right', '10', '4'],
  ['T45', '2', '-5', 'bottom', '4', '10'],
  ['T46', '-5', '-5', 'left', '10', '10'],
  ['T47', '-5', '5', 'left', '10', '10'],
  ['T48', '5', '-5', 'right', '10', '10'],
])('%s center and corner', (_, x, y, direction, w, h) => {
  const { shape, transform } = g.dShapeFromPoints(origin, point(x, y))
  if (shape.kind !== 'dShape') throw new Error('Expected DShape')
  expect([shape.parameters.direction, String(shape.parameters.width), String(shape.parameters.height)])
    .toEqual([direction, w, h])
  expect(xy(transform.position)).toBe('0,0')
  expect(String(transform.rotation)).toBe('0')
  if (x === '-5' && y === '2') {
    expect(box(g.localBounds(shape))).toBe('-5,-2,5,2')
    const arc = shape.components[3].geometry
    if (arc.kind !== 'arc') throw new Error('Expected arc')
    expect([xy(arc.center), arc.radius, arc.startAngle, arc.sweepAngle].join(',')).toBe('-3,0,2,90,180')
  }
})

test('T41–43 translated origin, zero extents and high precision 45° boundary', () => {
  for (const corner of [origin, point('0', '1'), point('1', '0')]) {
    expect(() => g.dShapeFromPoints(origin, corner)).toThrow(RangeError)
  }
  const moved = g.dShapeFromPoints(point('10', '20'), point('5', '22'))
  expect(xy(moved.transform.position)).toBe('10,20')
  expect(moved.shape.parameters).toMatchObject({ direction: 'left' })
  expect(box(g.localBounds(moved.shape))).toBe('-5,-2,5,2')
  const above = '1.' + '0'.repeat(38) + '1'
  expect(g.dShapeFromPoints(origin, point('1', above)).shape.parameters).toMatchObject({ direction: 'top' })
  expect(g.dShapeFromPoints(origin, point(above, '1')).shape.parameters).toMatchObject({ direction: 'right' })
})

const square = g.createRectangle(size('4', '4'))
const cases: [string, string, g.ResizeAnchor | undefined, string, string][] = [
  ['T13', '0', undefined, '2,0', '-1,-2,5,2'],
  ['T14', '0', { x: 'left' }, '3,0', '0,-2,6,2'],
  ['T15', '0', { x: 'right' }, '1,0', '-2,-2,4,2'],
  ['T16', '90', { x: 'left' }, '2,1', '0,-2,4,4'],
  ['T61', '0', { y: 'bottom' }, '2,1', '0,-2,4,4'],
  ['T62', '0', { y: 'top' }, '2,-1', '0,-4,4,2'],
  ['T63', '0', { x: 'left', y: 'bottom' }, '3,1', '0,-2,6,4'],
  ['T64', '180', { x: 'left' }, '1,0', '-2,-2,4,2'],
  ['T65', '270', { x: 'left' }, '2,-1', '0,-4,4,2'],
]
test.each(cases)('%s local anchors at %s degrees', (_, angle, anchor, position, bounds) => {
  const old = place(square, angle, point('2', '0'))
  const dimensions = size(anchor?.y && !anchor.x ? '4' : '6', anchor?.y ? '6' : '4')
  const next = g.resizeShape(old, dimensions, anchor)
  expect(xy(next.transform.position)).toBe(position)
  expect(next.transform.rotation.equals(old.transform.rotation)).toBe(true)
  expect(box(g.shapeWorldBounds(next))).toBe(bounds)
  expect(signature(next.shape)).toEqual(signature(square))
  expect(xy(old.transform.position)).toBe('2,0')
})

test('T66–67,70 general rotation, diameter and no-op precision', () => {
  const old = place(square, '30', point('2', '0'))
  const next = g.resizeShape(old, size('6', '4'), { x: 'left' })
  const anchor = g.localToWorld(point('-3', '0'), next.transform)
  // Original local (-2,0) rotates to (-sqrt(3),-1), then translates by (2,0).
  near(anchor.x, '0.2679491924311227064725536584941276330572')
  near(anchor.y, '-1')
  const c = g.resizeShape(place(g.createCircle({ radius: d('2') })), { radius: d('3') }, { x: 'left' })
  expect(xy(c.transform.position)).toBe('1,0')
  expect(box(g.shapeWorldBounds(c))).toBe('-2,-3,4,3')
  const precise = point('1.' + '5'.repeat(60), '0')
  const moved = g.withPosition(old, precise)
  expect(moved.shape).toBe(square)
  expect(g.resizeShape(moved, size('4.00', '4'), { x: 'left' })).toBe(moved)
  expect(g.pointsEqual(moved.transform.position, precise)).toBe(true)
})

test('T18,71,80 reject illegal edits and malformed runtime data', () => {
  for (const [shape, params] of [
    [square, size('0', '4')], [circle, { radius: d('-1') }], [vertical, size('2', '2')],
    [cap('right'), { ...size('3', '6'), direction: 'right' }],
  ] as const) {
    const original = place(shape)
    const before = JSON.stringify(original)
    expect(() => g.resizeShape(original, params)).toThrow(RangeError)
    expect(JSON.stringify(original)).toBe(before)
  }
  expect(() => cap('diagonal' as DShapeDirection)).toThrow(TypeError)
  for (const anchor of [{ x: 'top' }, { y: 'left' }, { z: 'center' }, null, []]) {
    expect(() => g.resizeShape(place(square), size('4', '4'), anchor as g.ResizeAnchor)).toThrow(TypeError)
  }
  expect(() => g.createCircle({ radius: {} as D })).toThrow(TypeError)
  expect(() => g.createRectangle({ width: '1' as unknown as D, height: d('2') })).toThrow(TypeError)
  expect(() => g.resizeShape(place(circle), size('1', '2'))).toThrow(TypeError)
  expect(() => g.placeShape(circle, { position: origin, rotation: d('360') })).toThrow(RangeError)
  expect(() => g.dShapeFromPoints(origin, {} as Point2D)).toThrow(TypeError)
  expect(() => g.shapeWorldBounds({ ...place(circle) })).toThrow(TypeError)
})

test('T19,72–75 reject forged parameters, duplicate keys, wrong order, wrong geometry and open contours', () => {
  const [bottom, right, top, left] = square.components
  for (const forged of [
    { ...square, parameters: size('8', '4') },
    { ...square, components: [bottom, bottom, top, left] },
    { ...square, components: [right, bottom, top, left] },
    { ...square, components: [{ ...bottom, geometry: circle.components[0].geometry }, right, top, left] },
    { ...square, components: [rectangle.components[0], right, top, left] },
    { ...square, components: [bottom, right, top] },
  ]) {
    expect(() => g.localBounds(Object.freeze(forged))).toThrow(TypeError)
    expect(() => place(forged)).toThrow(TypeError)
  }
})

test('T76 deeply immutable snapshots, no shared mutable input', () => {
  const params = size('4', '4')
  const shape = g.createRectangle(params)
  params.width = d('7')
  expect(String(shape.parameters.width)).toBe('4')
  function frozen(data: unknown) {
    if (data && typeof data === 'object') {
      expect(Object.isFrozen(data)).toBe(true)
      for (const value of Object.values(data)) frozen(value)
    }
  }
  for (const s of [shape, circle, vertical, cap('top')]) {
    frozen(place(s))
    frozen(g.worldComponents(place(s)))
    expect(Reflect.set(s.components[0], 'key', 'other')).toBe(false)
    expect(Reflect.set(s.components, 'length', 0)).toBe(false)
    expect(Reflect.set(s.parameters, 'width', d('0'))).toBe(false)
  }
})

test('T77–78 exact strict boundaries at tiny scales', () => {
  const above = '2.' + '0'.repeat(37) + '2'
  expect(g.oblongOrientation(g.createOblong(size(above, '2')))).toBe('horizontal')
  const almost = g.createDShape({ ...size(above, '4'), direction: 'left' })
  expect(g.width(g.localBounds(almost)).equals(d(above))).toBe(true)
  expect(() => g.createDShape({ ...size('1.' + '9'.repeat(50), '4'), direction: 'right' })).toThrow(RangeError)
  expect(() => g.createDShape({ ...size('4.' + '0'.repeat(48) + '1', '2'), direction: 'bottom' })).toThrow(RangeError)
  expect(box(g.localBounds(g.createOblong(size('4e-8000', '2e-8000')))))
    .toBe('-2e-8000,-1e-8000,2e-8000,1e-8000')
})

test('T79–80 reject lost dimensions, unreliable deltas, resource excess and swallowed anchor shifts', () => {
  const long = '1.' + '0'.repeat(50) + '1'
  const old = place(square, '0', point('1e60', '0'))
  const before = JSON.stringify(old)
  expect(() => g.resizeShape(old, size(long, '4'))).toThrow(RangeError)
  expect(() => g.resizeShape(old, size('6', '4'), { x: 'left' })).toThrow(RangeError)
  expect(JSON.stringify(old)).toBe(before)
  expect(() => g.dShapeFromPoints(origin, point('1', long))).toThrow(RangeError)
  expect(() => g.createCircle({ radius: d('9e9000000000000000') })).toThrow(RangeError)
  expect(() => g.createRectangle(size('1e-9000000000000000', '2'))).toThrow(RangeError)
  expect(() => g.createOblong(size('1e200', '1e-200'))).toThrow(RangeError)
  expect(() => g.createRectangle(size('1.' + '1'.repeat(10000), '2'))).toThrow(/budget/)
})

test('T17,36,52–53,60 world transforms preserve the local geometry of every contour', () => {
  for (const shape of [circle, ...contours.map(([, s]) => s)]) {
    const original = place(shape)
    const placed = g.withPosition(g.withRotation(original, d('-270')), point('10', '20'))
    expect(placed.shape).toBe(shape)
    const world = g.worldComponents(placed)
    expect(world.map(c => c.key + ':' + c.geometry.kind)).toEqual(signature(shape))
    for (const [i, { geometry: local }] of shape.components.entries()) {
      const actual = world[i].geometry
      const rotated = (p: Point2D) => [d('10').subtract(p.y), d('20').add(p.x)].join(',')
      if (local.kind === 'line' && actual.kind === 'line') {
        expect(xy(actual.start)).toBe(rotated(local.start))
        expect(xy(actual.end)).toBe(rotated(local.end))
      } else if (local.kind === 'arc' && actual.kind === 'arc') {
        expect(xy(actual.center)).toBe(rotated(local.center))
        expect(actual.radius.equals(local.radius)).toBe(true)
        expect(actual.sweepAngle.equals(local.sweepAngle)).toBe(true)
      }
    }
  }
})

test('T17,36,55 rectangle may swap aspect ratio and all DShape directions survive resize', () => {
  expect(box(g.localBounds(g.resizeShape(place(rectangle), size('4', '6')).shape))).toBe('-2,-3,2,3')
  for (const direction of ['top', 'bottom', 'left', 'right'] as const) {
    const old = cap(direction)
    const resized = g.resizeShape(place(old), { ...size('6', '8'), direction })
    expect(signature(resized.shape)).toEqual(signature(old))
    expect(resized.shape.parameters).toMatchObject({ direction })
    expect(box(g.localBounds(resized.shape))).toBe('-3,-4,3,4')
  }
})
