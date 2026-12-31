import { expect, test, vi } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import { point2D } from '@cp-web/domain-model'
import * as core from '@cp-web/application-core'
import { boundsCenter, shapeWorldBounds } from '@cp-web/geometry-core'
import { prepare, xy } from '@cp-web/renderer-2d'
import { project } from '../apps/web/src/scene.ts'
import { build } from '../apps/web/src/samples.ts'

const { objects } = build('IC Package')
const [, , , lead, land, other] = objects
if (land.kind !== 'land' || lead.kind !== 'lead') throw Error('fixture')
const labels = (...list: typeof objects) => project(core.createObjectCollection(list)).labels
const point = (x: string, y: string) => point2D(d(x), d(y))

test('AC01–07 hidden primary, reordered locked stack and rotated asymmetric lead', () => {
  expect(project(build('Shape Gallery')).labels).toEqual([])
  expect(labels(core.setLeadPinNumber(lead, ''), core.setLandPinNumber(land, ''))).toEqual([])
  const shape = build('Shape Gallery').objects.find(o => o.kind === 'lead')!
  const rotated = core.setObjectRotation(core.setLeadPinNumber(shape, '001-A/+a'), d('37'))
  const [label] = labels(core.setObjectLocked(rotated, true))
  expect(label.text).toBe('001-A/+a')
  expect(label.center).toEqual(boundsCenter(shapeWorldBounds(rotated.placedShape)))
  expect(label.center.x.equals(rotated.placedShape.transform.position.x)).toBe(false)
  const [a, b] = land.layers
  const moved = core.setPadstackLayerLocalPosition(land, b.id, point('12', '-5'))
  const sorted = core.reorderPadstackLayers(moved, [b.id, a.id])
  const hidden = core.setPadstackLayerVisible(sorted, a.id, false)
  const locked = core.setObjectLocked(core.setPadstackLayerLocked(hidden, b.id, true), true)
  expect(labels(locked)).toEqual([{ text: '1', center: point('-4.2', '2.25') }])
  expect(labels(core.setObjectVisible(locked, false))).toEqual([])
  const off = core.setPadstackLayerVisible(locked, b.id, false)
  expect(labels(off)).toEqual([])
  expect(labels(core.setPadstackLayerVisible(off, a.id, true))).toEqual(labels(land))
})

test('AC08–15 exact tuple, last paint order and checked screen projection', () => {
  const same = core.setLandPosition(land, lead.placedShape.transform.position)
  const pins = labels(other, land, lead)
  expect(pins.map(p => p.text)).toEqual(['1', '8', '1'])
  expect(labels(other, same, lead).map(p => p.text)).toEqual(['8', '1'])
  expect(labels(other, same, core.setObjectVisible(lead, false)).map(p => p.text)).toEqual(['1', '8'])
  expect(labels(core.setLandPinNumber(same, '01'), lead)).toHaveLength(2)
  const near = core.setLandPosition(land, point('-3.40000000000000000001', '2.25'))
  const pair = labels(near, lead)
  expect(pair).toHaveLength(2)
  expect(Object.isFrozen(pair) && pair.every(Object.isFrozen)).toBe(true)
  const frame = (x: string) => prepare([], { x: 100, y: 200, scale: 10 }, xy(500, 500), [],
    [...pair, { text: 'A', center: point(x, '0') }])
  expect(frame('0').labels.map(l => l.position)).toEqual([xy(66, 177.5), xy(66, 177.5), xy(100, 200)])
  for (const x of ['1e400', '-1e-400']) expect(() => frame(x)).toThrow(/renderer range/)
})

test('AC25–26 disabled labels skip only the hidden primary projection', () => {
  const hidden = core.setPadstackLayerVisible(land, land.primaryLayerId, false)
  const get = core.getPadstackLayerWorldBounds
  const spy = vi.spyOn(core, 'getPadstackLayerWorldBounds').mockImplementation((object, id) => {
    if (id === object.primaryLayerId) throw RangeError('primary')
    return get(object, id)
  })
  try {
    const collection = core.createObjectCollection([hidden])
    expect(project(collection, false).items).toHaveLength(1)
    expect(() => project(collection)).toThrow('primary')
    expect(() => project(core.createObjectCollection([land]), false)).toThrow('primary')
  } finally { spy.mockRestore() }
})
