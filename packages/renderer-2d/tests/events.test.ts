import { expect, test, vi } from 'vitest'
import { pan, world, xy, zoom } from '@cp-web/renderer-2d'
import { guarded } from '../src/events.ts'

const camera = { x: 1e308, y: 0, scale: 0.01 }
test.each([
  ['wheel delta', () => zoom(camera, xy(0, 0), NaN, 0, 600)],
  ['pointer location', () => xy(Infinity, 0)],
  ['drag overflow', () => pan(camera, 1e308, 0)],
  ['cursor report overflow', () => world(camera, xy(1, 0))],
] as const)('%s terminates the view once and ignores stale events', (_, operation) => {
  const controller = new AbortController()
  const fail = vi.fn(() => controller.abort())
  const publish = vi.fn()
  const handle = guarded(controller.signal, fail, (compute: () => unknown) => publish(compute()))
  expect(() => handle(operation)).not.toThrow()
  expect(fail).toHaveBeenCalledWith(expect.any(RangeError))
  handle(() => camera)
  handle(operation)
  expect(fail).toHaveBeenCalledTimes(1)
  expect(publish).not.toHaveBeenCalled()
})
