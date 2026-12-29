import { expect, test } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import {
  createObjectId, createPadstackLayerId, point2D, generateDefaultObjectName,
  type Land, type LayerType, type PadstackLayer, type PadstackLayerId, type StandardObject,
} from '@cp-web/domain-model'
import * as a from '@cp-web/application-core'
import * as g from '@cp-web/geometry-core'

const types = ['Top', 'Bottom', 'Soldermask_Top', 'Soldermask_Bottom',
  'Pastemask_Top', 'Pastemask_Bottom', 'Internal', 'Drill'] as const
const size = { width: d('6'), height: d('4') }
const shape = g.createRectangle(size)
const shapes = [shape, g.createCircle({ radius: d('2') }), g.createOblong(size),
  g.createDShape({ ...size, direction: 'right' })]
const key = (i: number) => createPadstackLayerId('550e8400-e29b-41d4-a716-44665544000' + i)
const upper = (id: PadstackLayerId) => id.toUpperCase() as PadstackLayerId
const layerInput = { id: key(0), type: 'Drill' as const, shape }
const first = a.createPadstackLayer(layerInput)
const layer = (type: LayerType, i: number, locked = false) =>
  a.createPadstackLayer({ id: key(i), shape, type, locked })
const top = layer('Top', 1)
const mask = layer('Soldermask_Top', 2, true)
const data = { id: createObjectId(key(0)), name: '焊盤 01', layers: [first, top, mask], pinNumber: '00a/1' }
const land = a.createLand(data)
const ids = data.layers.map(item => item.id)
const locked = a.setObjectLocked(land, true)
const transform = (x = '0', y = '0', angle = '-90') =>
  ({ position: { ...point2D(d(x), d(y)) }, rotation: d(angle) })

for (const type of types) {
  for (const candidate of shapes) {
    test('C02 C08 C09 C16 C30 sole ' + type + ' / ' + candidate.kind, () => {
      const item = a.createPadstackLayer({ ...layerInput, type, shape: candidate })
      const value = a.createLand({ id: data.id, name: data.name, layers: [item] })
      expect(Object.keys(value).sort()).toEqual(['common', 'kind', 'layers', 'pinNumber', 'primaryLayerId', 'transform'])
      expect(Object.keys(item).sort()).toEqual(['id', 'locked', 'placedShape', 'type', 'visible'])
      expect(value.layers[0]).toBe(item)
      expect(item.type).toBe(type)
      expect(value.primaryLayerId).toBe(item.id)
      expect(item.placedShape.shape).toBe(candidate)
      expect(value.pinNumber).toBe('')
      for (const flags of [item, value.common]) expect(flags).toMatchObject({ visible: true, locked: false })
      for (const t of [value.transform, item.placedShape.transform]) {
        expect(g.pointsEqual(t.position, point2D(d('0'), d('0')))).toBe(true)
        expect(t.rotation.equals(d('0'))).toBe(true)
        expect(Object.isFrozen(t.position)).toBe(true)
        expect(Object.isFrozen(t)).toBe(true)
      }
      for (const part of [value, value.layers, value.common, item, item.placedShape, candidate]) {
        expect(Object.isFrozen(part)).toBe(true)
      }
    })
  }
}

test('C03 C04 C05 C13 C19 capacity, exact types and normalized identities', () => {
  const full = types.map((type, i) => layer(type, i))
  expect(a.createLand({ ...data, layers: full }).layers).toHaveLength(8)
  for (const layers of [[], [...full, layer('Drill', 8)], [first, layer('Drill', 1)], [first, layer('Top', 0)]]) {
    expect(() => a.createLand({ ...data, layers })).toThrow(RangeError)
  }
  const duplicate = a.createPadstackLayer({ ...layerInput, type: 'Bottom', id: upper(first.id) })
  expect(duplicate.id).toBe(first.id)
  expect(() => a.createLand({ ...data, layers: [first, duplicate] })).toThrow(RangeError)
  expect(() => a.addPadstackLayer(a.createLand({ ...data, layers: full }), layer('Bottom', 8))).toThrow(RangeError)
  for (const bad of [duplicate, layer('Top', 8)]) expect(() => a.addPadstackLayer(land, bad)).toThrow(RangeError)
  for (const type of ['top', 'Top ', ' Bottom', 'Other', null, 1]) {
    expect(() => a.createPadstackLayer({ ...layerInput, type: type as LayerType })).toThrow(TypeError)
    expect(() => a.setPadstackLayerType(land, first.id, type as LayerType)).toThrow(TypeError)
  }
  expect(() => a.setPadstackLayerType(land, first.id, 'Top')).toThrow(RangeError)
  const other = a.createLand({ ...data, id: createObjectId(data.id.toUpperCase()) })
  expect(other).not.toBe(land)
  expect(other.common.id).toBe(land.common.id)
  expect(String(other.common.id)).toBe(first.id)
  expect(() => a.createPadstackLayer({ ...layerInput, id: 'bad' as never })).toThrow(TypeError)
})

test('C07 C08 C30 independent normalized transforms and exact primary position', () => {
  const primary = a.createPadstackLayer({ ...layerInput, transform: transform() })
  const offset = transform('1e-100', '-2', '450')
  const secondary = a.createPadstackLayer({ ...layerInput, type: 'Top', id: top.id, transform: offset })
  const world = transform('12', '5', '720.25')
  const value = a.createLand({ ...data, transform: world, layers: [primary, secondary] })
  expect(value.transform.position.x).toBe(world.position.x)
  expect(value.transform.rotation.equals(d('0.25'))).toBe(true)
  expect(primary.placedShape.transform.rotation.equals(d('270'))).toBe(true)
  expect(secondary.placedShape.transform.position.x).toBe(offset.position.x)
  expect(secondary.placedShape.transform.rotation.equals(d('90'))).toBe(true)
  expect(() => a.createLand({ ...data, layers: [secondary] })).toThrow(RangeError)
  for (const t of [transform('0', '1e-100'), transform('-1e-100')]) {
    const item = a.createPadstackLayer({ ...layerInput, transform: t })
    expect(() => a.createLand({ ...data, layers: [item] })).toThrow(RangeError)
  }
  const next = a.addPadstackLayer(value, mask)
  expect(next.layers[2].placedShape.transform.rotation.equals(d('0'))).toBe(true)
  expect(a.reorderPadstackLayers(value, [secondary.id, primary.id]).primaryLayerId).toBe(primary.id)
})

test('C09 C12 C29 shared object registration separates kinds, rejects copies and geometry on land', () => {
  const input = { id: data.id, name: data.name, placedShape: first.placedShape }
  for (const standard of [a.createOutline(input), a.createLead(input), a.createBoard(input)]) {
    a.assertFootprintObject(standard)
    a.assertStandardObject(standard)
    expect(() => a.assertLand(standard)).toThrow(TypeError)
    expect(() => a.assertPadstackLayer(standard)).toThrow(TypeError)
  }
  a.assertFootprintObject(land)
  expect(() => a.assertPadstackLayer(land)).toThrow(TypeError)
  expect(() => a.assertFootprintObject(first)).toThrow(TypeError)
  expect(() => a.assertStandardObject(land)).toThrow(TypeError)
  const fake = land as unknown as StandardObject
  expect(() => a.setObjectRotation(fake, d('0'))).toThrow(TypeError)
  expect(() => a.setObjectPosition(fake, land.transform.position)).toThrow(TypeError)
  expect(() => a.resizeObject(fake, size)).toThrow(TypeError)
  const copies = <T extends object>(item: T): T[] =>
    [Object.freeze({ ...item }), { ...item }, JSON.parse(JSON.stringify(item))]
  for (const bad of copies(shape)) expect(() => a.createPadstackLayer({ ...layerInput, shape: bad })).toThrow(TypeError)
  for (const bad of copies(first)) {
    expect(() => a.assertPadstackLayer(bad)).toThrow(TypeError)
    expect(() => a.createLand({ ...data, layers: [bad] })).toThrow(TypeError)
    expect(() => a.addPadstackLayer(land, bad)).toThrow(TypeError)
  }
  for (const bad of copies(land)) {
    expect(() => a.assertLand(bad)).toThrow(TypeError)
    expect(() => a.assertFootprintObject(bad)).toThrow(TypeError)
    expect(() => a.renameObject(bad, data.name)).toThrow(TypeError)
    expect(() => a.isPadstackLayerEffectivelyLocked(bad, top.id)).toThrow(TypeError)
  }
})

function checkRecord<T extends object>(record: T, accept: (value: T) => unknown) {
  let calls = 0
  const trap = () => { calls++; throw new Error('Unexpected property access') }
  accept(new Proxy(record, { get: trap, set: trap }))
  accept(Object.assign(Object.create(null), record))
  for (const key of Object.keys(record)) {
    for (const descriptor of [{ get: trap }, { set: trap }, { enumerable: false }]) {
      expect(() => accept(Object.defineProperty({ ...record }, key, descriptor))).toThrow(TypeError)
    }
    const inherited = Object.assign(Object.create(record), record)
    Reflect.deleteProperty(inherited, key)
    expect(() => accept(inherited)).toThrow(TypeError)
  }
  for (const bad of [null, [], { ...record, extra: undefined }, { ...record, [Symbol()]: 1 }]) {
    expect(() => accept(bad as T)).toThrow(TypeError)
  }
  expect(calls).toBe(0)
  expect(Object.isFrozen(record)).toBe(false)
}

test('C10 snapshot every level without rereading inputs', () => {
  const flags = { transform: transform(), locked: true, visible: false }
  checkRecord({ ...data, ...flags }, a.createLand)
  checkRecord({ ...layerInput, ...flags }, a.createPadstackLayer)
  for (const create of [(t: typeof flags.transform) => a.createLand({ ...data, transform: t }),
    (t: typeof flags.transform) => a.createPadstackLayer({ ...layerInput, transform: t })]) {
    checkRecord(flags.transform, create)
    checkRecord(flags.transform.position, position => create({ ...flags.transform, position }))
    for (const bad of [{}, { position: flags.transform.position }, { ...flags.transform, rotation: 0 },
      { ...flags.transform, position: { ...flags.transform.position, kind: 'vector' } },
      { ...flags.transform, position: { ...flags.transform.position, x: 1 } }]) {
      expect(() => create(bad as typeof flags.transform)).toThrow(TypeError)
    }
  }
  const omitted = { transform: undefined, visible: undefined, locked: undefined }
  expect(a.createLand({ ...data, ...omitted, pinNumber: undefined }).pinNumber).toBe('')
  expect(a.createPadstackLayer({ ...layerInput, ...omitted })).toEqual(first)
  for (const k of ['visible', 'locked', 'transform', 'id']) {
    expect(() => a.createLand({ ...data, [k]: null })).toThrow(TypeError)
    expect(() => a.createPadstackLayer({ ...layerInput, [k]: null })).toThrow(TypeError)
  }
  for (const k of ['id', 'layers', 'name']) {
    const missing = { ...data }
    Reflect.deleteProperty(missing, k)
    expect(() => a.createLand(missing)).toThrow(TypeError)
  }
  for (const k of ['id', 'type', 'shape']) {
    const missing = { ...layerInput }
    Reflect.deleteProperty(missing, k)
    expect(() => a.createPadstackLayer(missing)).toThrow(TypeError)
  }
  for (const k of ['kind', 'primaryLayerId', 'common']) {
    expect(() => a.createLand({ ...data, [k]: undefined })).toThrow(TypeError)
  }
  for (const k of ['placedShape', 'name', 'pinNumber']) {
    expect(() => a.createPadstackLayer({ ...layerInput, [k]: undefined })).toThrow(TypeError)
  }
})

function checkArray<T>(items: T[], accept: (values: T[]) => unknown) {
  let calls = 0
  const trap = () => { calls++; throw new Error('External array read') }
  accept(new Proxy(items, { get: trap }))
  const inherited = Object.setPrototypeOf(Array(items.length), items)
  for (const bad of [Array(items.length), inherited, {}, null, Object.assign([...items], { extra: 1 }),
    Object.assign([...items], { [Symbol()]: 1 }), Object.defineProperty([...items], '0', { get: trap }),
    Object.defineProperty([...items], '0', { set: trap }), Object.defineProperty([...items], '0', { enumerable: false })]) {
    expect(() => accept(bad as T[])).toThrow(TypeError)
  }
  expect(calls).toBe(0)
  expect(Object.isFrozen(items)).toBe(false)
}

test('C11 capture dense layer and permutation arrays independently', () => {
  const layers = [...data.layers]
  checkArray(layers, values => a.createLand({ ...data, layers: values }))
  checkArray(ids, values => a.reorderPadstackLayers(land, values))
  const value = a.createLand({ ...data, layers })
  layers.reverse()
  expect(value.layers[0]).toBe(first)
  expect(value.layers).not.toBe(layers)
})

function unchangedIdentity(next: Land, previous = land) {
  a.assertFootprintObject(next)
  a.assertLand(previous)
  a.assertLand(next)
  expect(next).not.toBe(previous)
  expect(next.kind).toBe('land')
  expect(next.common.id).toBe(previous.common.id)
  expect(next.transform).toBe(previous.transform)
  expect(next.primaryLayerId).toBe(previous.primaryLayerId)
  expect(Object.isFrozen(next)).toBe(true)
  expect(Object.isFrozen(next.layers)).toBe(true)
  for (const item of next.layers) {
    a.assertPadstackLayer(item)
    expect(Object.isFrozen(item)).toBe(true)
  }
}

test('C14 C15 C24 C25 common changes and land pin share their unchanged children', () => {
  for (const value of ['', ' invalid', 'bad\nname']) {
    expect(() => a.createLand({ ...data, name: value })).toThrow(TypeError)
    if (value) expect(() => a.createLand({ ...data, pinNumber: value })).toThrow(TypeError)
  }
  const renamed = a.renameObject(land, 'new')
  expect(renamed.common.name).toBe('new')
  const hidden = a.setObjectVisible(land, false)
  expect(hidden.common.visible).toBe(false)
  for (const next of [renamed, hidden, locked]) {
    unchangedIdentity(next)
    expect(next.layers).toBe(land.layers)
    expect(next.common).not.toBe(land.common)
    expect(next.pinNumber).toBe(data.pinNumber)
  }
  const pinned = a.setLandPinNumber(land, '01A/2')
  unchangedIdentity(pinned)
  expect(pinned.common).toBe(land.common)
  expect(pinned.layers).toBe(land.layers)
  expect(pinned.pinNumber).toBe('01A/2')
  expect(a.setLandPinNumber(pinned, '').pinNumber).toBe('')
  expect(a.renameObject(land, data.name)).toBe(land)
  expect(a.setLandPinNumber(land, data.pinNumber)).toBe(land)
  expect(a.setObjectVisible(land, true)).toBe(land)
  expect(a.setObjectLocked(land, false)).toBe(land)
  expect(a.setObjectLocked(locked, false)).toEqual(land)
  for (const value of [data.name, 'new']) expect(() => a.renameObject(locked, value)).toThrow(RangeError)
  for (const value of [data.pinNumber, 'new']) expect(() => a.setLandPinNumber(locked, value)).toThrow(RangeError)
})

test('C16 C17 C18 parent and layer truth tables, retained flags and exceptions', () => {
  for (const parent of [true, false]) {
    for (const child of [true, false]) {
      const base = a.setPadstackLayerLocked(a.setPadstackLayerVisible(land, top.id, child), top.id, child)
      const next = a.setObjectLocked(a.setObjectVisible(base, parent), parent)
      expect(next.layers).toBe(base.layers)
      expect(next.layers[1]).toMatchObject({ visible: child, locked: child })
      expect(a.isPadstackLayerEffectivelyLocked(next, upper(top.id))).toBe(parent || child)
      expect(a.isPadstackLayerEffectivelyVisible(next, upper(top.id))).toBe(parent && child)
      expect(a.setPadstackLayerVisible(next, top.id, !child).layers[1].visible).toBe(!child)
      expect(a.setPadstackLayerVisible(next, top.id, child)).toBe(next)
      if (parent) {
        for (const flag of [true, false]) expect(() => a.setPadstackLayerLocked(next, top.id, flag)).toThrow(RangeError)
      } else {
        expect(a.setPadstackLayerLocked(next, top.id, !child).layers[1].locked).toBe(!child)
        expect(a.setPadstackLayerLocked(next, top.id, child)).toBe(next)
      }
    }
  }
})

function layerChange(next: Land, expected: PadstackLayer[], before = land) {
  unchangedIdentity(next, before)
  expect(next.common).toBe(before.common)
  expect(next.pinNumber).toBe(before.pinNumber)
  expect(next.layers).not.toBe(before.layers)
  expect(next.layers).toHaveLength(expected.length)
  expected.forEach((item, i) => expect(next.layers[i]).toBe(item))
}

test('C19 C20 C24 append locked candidate, remove only unlocked secondary in order', () => {
  const extra = layer('Bottom', 3, true)
  layerChange(a.addPadstackLayer(land, extra), [first, top, mask, extra])
  layerChange(a.removePadstackLayer(land, upper(top.id)), [first, mask])
  expect(() => a.addPadstackLayer(locked, extra)).toThrow(RangeError)
  expect(() => a.removePadstackLayer(locked, top.id)).toThrow(RangeError)
  for (const item of [first, mask]) expect(() => a.removePadstackLayer(land, item.id)).toThrow(RangeError)
})

test('C06 C14 C21–25 primary follows its ID across reorder and type changes', () => {
  const circle = a.createPadstackLayer({ id: top.id, type: 'Top', shape: shapes[1] })
  const original = a.createLand({ ...data, layers: [first, circle, mask] })
  const sorted = a.reorderPadstackLayers(original, [circle.id, mask.id, upper(first.id)])
  layerChange(sorted, [circle, mask, first], original)
  const changed = a.setPadstackLayerType(sorted, upper(first.id), 'Bottom')
  const primary = changed.layers.find(item => item.id === changed.primaryLayerId)!
  layerChange(changed, [circle, mask, primary], sorted)
  expect(primary.type).toBe('Bottom')
  expect(primary.placedShape).toBe(first.placedShape)
  expect(generateDefaultObjectName(primary.placedShape.shape.kind, ['Rectangle_1'])).toBe('Rectangle_2')
  expect(() => a.removePadstackLayer(changed, primary.id)).toThrow(RangeError)
  expect(a.reorderPadstackLayers(land, ids.map(upper))).toBe(land)
  for (const order of [ids, [...ids].reverse()]) expect(() => a.reorderPadstackLayers(locked, order)).toThrow(RangeError)
  for (const order of [[], ids.slice(1), [...ids, key(9)], [first.id, upper(first.id), mask.id],
    [first.id, top.id, key(9)]]) expect(() => a.reorderPadstackLayers(land, order)).toThrow(RangeError)
})

test('C21 C24 C25 layer edits preserve geometry and other instances, lock before equality', () => {
  const edits = [a.setPadstackLayerType(land, top.id, 'Bottom'), a.setPadstackLayerVisible(land, top.id, false),
    a.setPadstackLayerLocked(land, top.id, true)]
  expect(edits[0].layers[1].type).toBe('Bottom')
  expect(edits[1].layers[1].visible).toBe(false)
  expect(edits[2].layers[1].locked).toBe(true)
  for (const next of edits) {
    const item = next.layers[1]
    layerChange(next, [first, item, mask])
    expect(item).not.toBe(top)
    expect(item.id).toBe(top.id)
    expect(item.placedShape).toBe(top.placedShape)
  }
  expect(a.setPadstackLayerType(land, top.id, 'Top')).toBe(land)
  for (const type of ['Bottom', mask.type] as const) expect(() => a.setPadstackLayerType(land, mask.id, type)).toThrow(RangeError)
  for (const type of ['Bottom', top.type] as const) expect(() => a.setPadstackLayerType(locked, top.id, type)).toThrow(RangeError)
})

test('C26 validate before lock, preserve lower errors and original candidates', () => {
  const before = JSON.stringify(locked)
  const sentinel = new RangeError('descriptor')
  const poison = new Proxy(ids, { ownKeys() { throw sentinel } })
  expect(() => a.reorderPadstackLayers({ ...land }, poison)).toThrow(TypeError)
  expect.assertions(13)
  try { a.reorderPadstackLayers(locked, poison) } catch (error) { expect(error).toBe(sentinel) }
  expect(() => a.reorderPadstackLayers(locked, [top.id, top.id, 'bad' as never])).toThrow(TypeError)
  expect(() => a.setLandPinNumber(locked, ' bad')).toThrow(TypeError)
  expect(() => a.setPadstackLayerLocked(locked, key(9), 1 as never)).toThrow(TypeError)
  expect(() => a.setPadstackLayerVisible(locked, first.id, null as never)).toThrow(TypeError)
  expect(() => a.addPadstackLayer(locked, { ...first })).toThrow(TypeError)
  expect(() => a.removePadstackLayer(locked, 'x' as never)).toThrow(TypeError)
  expect(() => a.isPadstackLayerEffectivelyLocked(locked, key(9))).toThrow(RangeError)
  expect(() => a.isPadstackLayerEffectivelyVisible(a.setObjectVisible(land, false), key(9))).toThrow(RangeError)
  expect(() => a.setPadstackLayerType(locked, key(9), 'invalid' as never)).toThrow(TypeError)
  expect(JSON.stringify(locked)).toBe(before)
  expect(locked.layers).toBe(land.layers)
  a.assertLand(locked)
  a.assertPadstackLayer(mask)
})

test('C26 candidate conflicts precede the parent lock even when both are range errors', () => {
  function failure(call: () => unknown) {
    try { call() } catch (error) {
      if (error instanceof RangeError) return error.message
      throw error
    }
    throw new Error('Expected a range error')
  }
  const lockReason = failure(() => a.setPadstackLayerType(locked, top.id, 'Bottom'))
  for (const conflict of [
    (value: Land) => a.setPadstackLayerType(value, top.id, first.type),
    (value: Land) => a.removePadstackLayer(value, first.id),
    (value: Land) => a.addPadstackLayer(value, first),
    (value: Land) => a.reorderPadstackLayers(value, [first.id]),
  ]) {
    const reason = failure(() => conflict(land))
    expect(reason).not.toBe(lockReason)
    expect(failure(() => conflict(locked))).toBe(reason)
  }
})
