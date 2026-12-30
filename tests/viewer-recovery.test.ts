import { expect, test, vi } from 'vitest'
import * as geometry from '@cp-web/geometry-core'
import { createObjectId, createPadstackLayerId } from '@cp-web/domain-model'
import { createLand, createPadstackLayer, createObjectCollection } from '@cp-web/application-core'
import { decimal } from '@cp-web/shared'
import { box, fit, xy } from '@cp-web/renderer-2d'
import { loadSample, project, rowKey } from '../apps/web/src/scene.ts'

test('projection failure clears content and a subsequent sample fits independently', () => {
  const bounds = vi.spyOn(geometry, 'shapeWorldBounds').mockImplementationOnce(() => {
    throw new RangeError('projection failed')
  })
  try {
    const failed = loadSample('Shape Gallery')
    expect(failed.sample).toBe('Shape Gallery')
    expect(failed.error).toContain('projection failed')
    expect(failed.rows).toEqual([])
    expect(failed.collection).toBeUndefined()
    expect(failed.items).toBeUndefined()
  } finally {
    bounds.mockRestore()
  }
  const next = loadSample('IC Package')
  expect(next.error).toBeUndefined()
  expect(next.rows.length).toBeGreaterThan(0)
  expect(fit(xy(648, 498), next.items!.map(item => box(item.bounds)))?.camera)
    .toEqual({ x: 324, y: 249, scale: 50 })
})

test('equal object and layer UUIDs produce stable, parent-qualified row keys', () => {
  const uuid = '7cc42523-90f1-4156-93fb-6be48b03537a'
  const layer = createPadstackLayer({
    id: createPadstackLayerId(uuid), type: 'Top', shape: geometry.createCircle({ radius: decimal('1') }),
  })
  const land = createLand({ id: createObjectId(uuid), name: 'Pad', layers: [layer] })
  const collection = createObjectCollection([land])
  const keys = project(collection).rows.map(rowKey)
  expect(keys).toEqual(['object:' + uuid, 'layer:' + uuid + ':' + uuid])
  expect(project(collection).rows.map(rowKey)).toEqual(keys)
})
