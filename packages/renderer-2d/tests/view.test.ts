import { test, expect } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import { arcComponent, lineComponent, point2D } from '@cp-web/domain-model'
import { boundingBox } from '@cp-web/geometry-core'
import { box, fit, grid, pan, points, resize, screen, world, xy, zoom } from '@cp-web/renderer-2d'

const c = { x: 100, y: 80, scale: 20 }
const size = xy(200, 160)
const unit = { x: 0, y: 0, scale: 1 }
const p = (x = '0', y = '0') => point2D(d(x), d(y))

test('CSS coordinates reflect once, pan follows pointer and resize keeps center', () => {
  expect(screen(c, xy(1, 1))).toEqual(xy(120, 60))
  expect(world(c, xy(120, 60))).toEqual(xy(1, 1))
  const moved = pan(c, -11, 7)
  expect(screen(moved, xy(1, 1))).toEqual(xy(109, 67))
  expect(resize(moved, size, xy(300, 100))).toEqual({ x: 139, y: 57, scale: 20 })
})
test.each([0, Infinity, -1, NaN])('invalid scale %s', scale => {
  expect(() => world({ ...c, scale }, size)).toThrow()
  expect(() => screen({ ...c, scale }, size)).toThrow()
})
test.each([[-1e6, 100000], [1e6, 0.01], [0, 20]])('anchor at delta %s', (delta, s) => {
  const at = xy(36, 55)
  const next = zoom(c, at, delta, 0, 160)
  expect(next.scale).toBe(s)
  const result = screen(next, world(c, at))
  expect(result.x).toBeCloseTo(at.x, 9)
  expect(result.y).toBeCloseTo(at.y, 9)
})
test('wheel modes', () => {
  expect(zoom(c, size, 160, 0, 160)).toEqual(zoom(c, size, 10, 1, 160))
  expect(zoom(c, size, 160, 0, 160)).toEqual(zoom(c, size, 1, 2, 160))
  expect(() => zoom(c, size, Infinity, 0, 160)).toThrow()
})
test('fit padding, deferred, empty, tiny and clamped', () => {
  const b = { left: 0, right: 4, bottom: -2, top: 2 }
  expect(fit(size, [b])?.camera).toEqual({ x: 44, y: 80, scale: 28 })
  expect(fit(xy(0, 100), [b])).toBeUndefined()
  expect(fit(size, [])?.camera).toEqual({ ...c, scale: 40 })
  expect(fit(xy(4, 4), [b])?.camera.scale).toBe(0.5)
  expect(fit(xy(60, 60), [b])?.camera.scale).toBe(3)
  expect(fit(size, [{ ...b, right: 1e7 }])?.limited).toBe(true)
})
test('grid anchored, adaptive and safe', () => {
  expect(grid(c, size)).toEqual({ step: 2, x: [20, 60, 100, 140, 180], y: [0, 40, 80, 120, 160] })
  expect(grid({ ...c, scale: 17 }, size).step).toBe(5)
  expect(grid(c, xy(1e8, 160)).x.length).toBeLessThanOrEqual(512)
  expect(() => grid({ ...c, x: 1e30 }, size)).toThrow()
})
test.each([90, -90, 360, -360])('signed sweep %s', s => {
  const path = points(arcComponent(p('1', '2'), d('2'), d('0'), d(String(s))), unit)
  expect(path[0]).toEqual(xy(3, -2))
  expect(Math.sign(path[1].y + 2)).toBe(-Math.sign(s))
  if (Math.abs(s) === 360) expect(path.at(-1)).toEqual(path[0])
  else expect(path.at(-1)?.y).toBeCloseTo(-2 - 2 * Math.sign(s))
})
test('radius budget, underflow, endpoint and bounds collapse, derived overflow', () => {
  for (const r of ['1e30', '1e-500', '1e500']) {
    expect(() => points(arcComponent(p(), d(r), d('0'), d('180')), unit)).toThrow()
  }
  const a = '10000000000000000', b = '10000000000000001'
  expect(() => points(lineComponent(p(a), p(b)), unit)).toThrow()
  expect(() => box(boundingBox(d(a), d('0'), d(b), d('2')))).toThrow()
  expect(() => screen(c, xy(1e308, 0))).toThrow()
})
