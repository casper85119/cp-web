import { expect, test } from 'vitest'
import { decimal as d, type DecimalValue } from '@cp-web/shared'
import {
  createObjectId, createPadstackLayerId, point2D, type FootprintObject, type ObjectCollection,
  type ObjectId, type LayerType, type ShapeComponentKey, type ComponentReference,
} from '@cp-web/domain-model'
import * as a from '@cp-web/application-core'
import * as g from '@cp-web/geometry-core'

const create = a.createObjectCollection
const add = a.addCollectionObject
const remove = a.removeCollectionObject
const find = a.findCollectionObject
const update = a.updateCollectionObject
const local = a.resolveCollectionLocalComponent
const world = a.resolveCollectionWorldComponent
type Op = a.CollectionObjectOperation
const id = (n: number) => createObjectId('550e8400-e29b-41d4-a716-' + String(n).padStart(12, '0'))
const lid = (n: number) => createPadstackLayerId(id(n))
const point = (x: string, y = '0') => point2D(d(x), d(y))
const frame = (x = '0', y = '0', angle = '0') => g.transform2D(point(x, y), d(angle))
const size = (width = '4', height = '2') => ({ width: d(width), height: d(height) })
const rectangle = g.createRectangle(size())
const placedShape = g.placeShape(rectangle, frame())
const common = (n: number) => ({ id: id(n), name: 'A' })
const standard = (n: number) => ({ ...common(n), placedShape })
const lead = (n: number, pinNumber = '') => a.createLead({ ...standard(n), pinNumber })
const layer = (n: number, type: LayerType, x = '0', locked = false) =>
  a.createPadstackLayer({ id: lid(n), type, shape: rectangle, transform: frame(x), locked, visible: !locked })
const land = (n: number, pinNumber = '', layers = [layer(n, 'Drill')]) =>
  a.createLand({ ...common(n), layers, pinNumber })
const primary = layer(3, 'Drill')
const secondary = layer(5, 'Top', '0.5')
const base = land(3, '1', [primary, secondary])
const outline = a.createOutline(standard(1))
const board = a.createBoard(standard(4))
const mixed = [outline, lead(2, '1'), base, board]
const all = create(mixed)
const edit = (op: Op, c = all) => update(c, id(3), op)
function getLand(c: ObjectCollection) {
  const object = find(c, id(3))
  a.assertLand(object)
  return object
}

test('F01 empty and mixed collections own only a frozen shallow copy', () => {
  expect(create([]).objects).toEqual([])
  const input = [...mixed]
  const c = create(input)
  a.assertObjectCollection(c)
  expect(Object.keys(c)).toEqual(['objects'])
  expect(Object.isFrozen(c) && Object.isFrozen(c.objects)).toBe(true)
  expect(input).toEqual(mixed)
  input.reverse()
  mixed.forEach((item, i) => expect(c.objects[i]).toBe(item))
})

test('F02 dense own data only, no getter or iterator calls', () => {
  let calls = 0
  const get = () => { calls++; return board }
  const inherited = Object.setPrototypeOf(new Array(1), { 0: board })
  for (const input of [new Array(1), inherited, Object.assign([], { extra: 1 }),
    Object.assign([board], { [Symbol.iterator]: get }),
    Object.defineProperty([board], 0, { get }), Object.defineProperty([board], 0, { enumerable: false })]) {
    expect(() => create(input)).toThrow(TypeError)
  }
  expect(create(Object.setPrototypeOf([board], { [Symbol.iterator]: get })).objects[0]).toBe(board)
  expect(calls).toBe(0)
})

test('F03–05 provenance before uniqueness, separate UUID namespaces', () => {
  for (const fake of [{ ...all }, Object.freeze({ ...all }), JSON.parse(JSON.stringify(all))]) {
    expect(() => a.assertObjectCollection(fake)).toThrow(TypeError)
    expect(() => add(fake, board)).toThrow(TypeError)
    expect(() => remove(fake, id(1))).toThrow(TypeError)
    expect(() => find(fake, id(1))).toThrow(TypeError)
    expect(() => update(fake, id(1), { kind: 'setObjectLocked', locked: true })).toThrow(TypeError)
  }
  for (const fake of [{ ...board }, Object.freeze({ ...base }), JSON.parse(JSON.stringify(outline))]) {
    expect(() => create([board, board, fake])).toThrow(TypeError)
    expect(() => add(all, fake)).toThrow(TypeError)
  }
  for (const object of [outline, lead(1), land(1), a.createBoard(standard(1))]) {
    expect(() => create([outline, object])).toThrow(RangeError)
  }
  expect(base.primaryLayerId as string).toBe(base.common.id)
  expect(() => add(all, land(8, '', [layer(5, 'Bottom')]))).toThrow(RangeError)
})

test('F06–07 exact pins per kind, duplicates never exempt, names may repeat', () => {
  for (const factory of [lead, land]) {
    const objects = ['', '', '01', '1', 'a', 'A'].map((pin, i) => factory(i, pin))
    expect(create(objects).objects).toHaveLength(6)
    for (const duplicate of [a.setObjectVisible(factory(20, '1'), false), a.setObjectLocked(factory(20, '1'), true)]) {
      expect(() => create([...objects, duplicate])).toThrow(RangeError)
    }
  }
  expect(create([lead(1, '1'), land(2, '1')]).objects).toHaveLength(2)
})

test('F08–10 normalized lookup, append, ordered removal and missing targets', () => {
  const upper = id(3).toUpperCase() as ObjectId
  expect(find(all, upper)).toBe(base)
  expect(find(all, id(9))).toBeUndefined()
  expect(() => find(all, 'bad' as ObjectId)).toThrow(TypeError)
  expect(() => remove(all, id(9))).toThrow(RangeError)
  expect(() => update(all, id(9), { kind: 'renameObject', name: 'B' })).toThrow(RangeError)
  const locked = a.setObjectLocked(lead(9), true)
  expect(add(all, locked).objects).toEqual([...mixed, locked])
  expect(() => add(all, board)).toThrow(RangeError)
  expect(remove(all, upper).objects).toEqual([outline, mixed[1], board])
  expect(all.objects).toEqual(mixed)
})

test('F11–12 locked object or any locked layer blocks deletion until unlocked', () => {
  for (const item of [board, base]) {
    const c = create([a.setObjectLocked(a.setObjectVisible(item, false), true)])
    const key = item.common.id
    expect(() => remove(c, key)).toThrow(RangeError)
    expect(remove(update(c, key, { kind: 'setObjectLocked', locked: false }), key).objects).toEqual([])
  }
  for (const layerId of [primary.id, secondary.id]) {
    const locked = edit({ kind: 'setPadstackLayerLocked', layerId, locked: true })
    const hidden = edit({ kind: 'setPadstackLayerVisible', layerId, visible: false }, locked)
    for (const c of [locked, hidden]) expect(() => remove(c, id(3))).toThrow(RangeError)
    expect(remove(edit({ kind: 'setPadstackLayerLocked', layerId, locked: false }, hidden), id(3)).objects).toHaveLength(3)
  }
})

test('F13 F19 all operations delegate to the matching API at the target index', () => {
  const pin = lead(2, '1')
  const c = create([outline, pin, base, board])
  const layerId = secondary.id
  const position = point('2', '3')
  const rotation = d('30')
  const parameters = size('6')
  const extra = layer(7, 'Internal')
  const ids = [layerId, primary.id]
  const cases: [Op, FootprintObject][] = [
    [{ kind: 'renameObject', name: 'B' }, a.renameObject(pin, 'B')],
    [{ kind: 'setObjectVisible', visible: false }, a.setObjectVisible(pin, false)],
    [{ kind: 'setObjectLocked', locked: true }, a.setObjectLocked(pin, true)],
    [{ kind: 'setLeadPinNumber', pinNumber: '2' }, a.setLeadPinNumber(pin, '2')],
    [{ kind: 'setObjectPosition', position }, a.setObjectPosition(pin, position)],
    [{ kind: 'setObjectRotation', rotation }, a.setObjectRotation(pin, rotation)],
    [{ kind: 'resizeObject', parameters, anchor: undefined }, a.resizeObject(pin, parameters)],
    [{ kind: 'setLandPinNumber', pinNumber: '2' }, a.setLandPinNumber(base, '2')],
    [{ kind: 'setLandPosition', position }, a.setLandPosition(base, position)],
    [{ kind: 'setLandRotation', rotation }, a.setLandRotation(base, rotation)],
    [{ kind: 'addPadstackLayer', layer: extra }, a.addPadstackLayer(base, extra)],
    [{ kind: 'removePadstackLayer', layerId }, a.removePadstackLayer(base, layerId)],
    [{ kind: 'reorderPadstackLayers', ids }, a.reorderPadstackLayers(base, ids)],
    [{ kind: 'setPadstackLayerType', layerId, type: 'Bottom' }, a.setPadstackLayerType(base, layerId, 'Bottom')],
    [{ kind: 'setPadstackLayerVisible', layerId, visible: false }, a.setPadstackLayerVisible(base, layerId, false)],
    [{ kind: 'setPadstackLayerLocked', layerId, locked: true }, a.setPadstackLayerLocked(base, layerId, true)],
    [{ kind: 'setPadstackLayerLocalPosition', layerId, position }, a.setPadstackLayerLocalPosition(base, layerId, position)],
    [{ kind: 'setPadstackLayerLocalRotation', layerId, rotation }, a.setPadstackLayerLocalRotation(base, layerId, rotation)],
    [{ kind: 'resizePadstackLayer', layerId, parameters }, a.resizePadstackLayer(base, layerId, parameters)],
  ]
  expect(new Set(cases.map(([op]) => op.kind)).size).toBe(19)
  for (const [op, expected] of cases) {
    const key = expected.common.id
    const result = update(c, key, op)
    expect(result).not.toBe(c)
    c.objects.forEach((original, i) => {
      if (original.common.id === key) {
        expect(result.objects[i]).not.toBe(original)
        expect(result.objects[i]).toStrictEqual(expected)
      } else expect(result.objects[i]).toBe(original)
    })
  }
  const next = getLand(edit({ kind: 'setPadstackLayerLocalPosition', layerId, position }))
  expect(next.layers[0]).toBe(primary)
  expect(next.layers[1].placedShape.shape).toBe(secondary.placedShape.shape)
})

test('F14–15 strict variant snapshots, no replacement or callbacks', () => {
  let reads = 0
  const get = () => { reads++; return 'B' }
  const rename = { kind: 'renameObject', name: 'B' } as const
  const resize = { kind: 'resizeObject', parameters: size() }
  const replacement = a.renameObject(outline, 'B')
  for (const op of [null, [], get, replacement, { replacement }, { patch: rename }, { ...rename, replacement },
    { ...rename, [Symbol()]: 1 }, { ...rename, locked: false }, { kind: 'unknown' }, { kind: 'toString' },
    { kind: 'renameObject' }, { ...resize, anchor: null }, Object.create(rename),
    Object.assign(Object.create({ anchor: undefined }), resize),
    Object.defineProperty({ ...rename }, 'kind', { get }), Object.defineProperty({ ...rename }, 'name', { get }),
    Object.defineProperty({ ...rename }, 'name', { enumerable: false })]) {
    expect(() => update(all, id(1), op as Op)).toThrow(TypeError)
  }
  expect(reads).toBe(0)
  const keys: PropertyKey[] = []
  const captured = new Proxy(rename, {
    get() { throw new Error('Unexpected read') },
    getOwnPropertyDescriptor(target, key) {
      if (Object.hasOwn(target, key)) keys.push(key)
      return Reflect.getOwnPropertyDescriptor(target, key)
    },
  })
  expect(update(all, id(1), captured).objects[0].common.name).toBe('B')
  expect(keys).toEqual(['kind', 'name'])
  expect(() => update(all, id(1), { kind: 'setLeadPinNumber', pinNumber: '2' })).toThrow(TypeError)
  expect(() => update(all, id(1), { kind: 'setLandRotation', rotation: d('1') })).toThrow(TypeError)
  expect(() => edit({ kind: 'setObjectPosition', position: point('0') })).toThrow(TypeError)
})

test('F16–18 F29 conflicts, locks, protected no-ops and geometry leave the snapshot intact', () => {
  const c = create([...mixed, lead(7, '2'), land(8, '2')])
  const before = JSON.stringify(c)
  expect(() => update(c, id(2), { kind: 'setLeadPinNumber', pinNumber: '2' })).toThrow(RangeError)
  expect(() => edit({ kind: 'setLandPinNumber', pinNumber: '2' }, c)).toThrow(RangeError)
  expect(() => edit({ kind: 'addPadstackLayer', layer: layer(8, 'Bottom') }, c)).toThrow(RangeError)
  expect(() => edit({ kind: 'setPadstackLayerLocalPosition', layerId: primary.id, position: point('0') }, c)).toThrow(RangeError)
  const locked = edit({ kind: 'setObjectLocked', locked: true }, c)
  expect(() => edit({ kind: 'renameObject', name: 'A' }, locked)).toThrow(RangeError)
  expect(() => edit({ kind: 'setPadstackLayerLocked', layerId: primary.id, locked: false }, locked)).toThrow(RangeError)
  const child = edit({ kind: 'setPadstackLayerLocked', layerId: secondary.id, locked: true }, c)
  expect(edit({ kind: 'setLandRotation', rotation: d('360') }, child)).toBe(child)
  expect(() => edit({ kind: 'setLandPosition', position: point('1') }, child)).toThrow(RangeError)
  expect(() => edit({ kind: 'resizePadstackLayer', layerId: primary.id, parameters: size('6'), anchor: { x: 'left' } }, child)).toThrow(RangeError)
  expect(() => update(c, id(1), { kind: 'resizeObject', parameters: { radius: d('2') } })).toThrow(TypeError)
  expect(() => a.createBoard({ ...common(1), placedShape: { ...placedShape } })).toThrow(TypeError)
  expect(JSON.stringify(c)).toBe(before)
  expect(getLand(c)).toBe(base)
})

test('F17 shape axis and direction cannot change', () => {
  const object = a.createBoard({ ...common(1), placedShape: g.placeShape(g.createOblong(size()), frame()) })
  const shape = g.createDShape({ ...size(), direction: 'right' })
  const c = create([object, land(3, '', [a.createPadstackLayer({ id: primary.id, type: 'Top', shape })])])
  expect(() => update(c, id(1), { kind: 'resizeObject', parameters: size('2', '4') })).toThrow(RangeError)
  expect(() => edit({ kind: 'resizePadstackLayer', layerId: primary.id, parameters: { ...size(), direction: 'left' } }, c)).toThrow(RangeError)
})

const ref = (layerId = secondary.id, componentKey: ShapeComponentKey = 'right'): ComponentReference =>
  ({ kind: 'land', objectId: id(3), layerId, componentKey })
function geometry(result: a.CollectionComponentReferenceResolution) {
  if (result.status !== 'resolved') throw new Error(result.reason)
  return result.component.geometry
}

test('F20–24 resolution validates before lookup, deletion never retargets by name, type or index', () => {
  const removed = edit({ kind: 'removePadstackLayer', layerId: secondary.id })
  const rebuilt = edit({ kind: 'addPadstackLayer', layer: layer(9, 'Top', '0.5') }, removed)
  const replaced = add(remove(all, id(3)), land(9, '1', [primary, secondary]))
  for (const resolve of [local, world]) {
    expect(() => resolve({ ...all }, new Proxy(ref(), { ownKeys() { throw new Error('Read reference') } }))).toThrow(TypeError)
    expect(() => resolve(replaced, { ...ref(), layerId: 'bad' } as ComponentReference)).toThrow(TypeError)
    expect(resolve(all, ref()).status).toBe('resolved')
    expect(resolve(all, { ...ref(), objectId: id(1) })).toEqual({ status: 'invalid', reason: 'object-kind-mismatch' })
    for (const c of [removed, rebuilt]) expect(resolve(c, ref())).toEqual({ status: 'invalid', reason: 'layer-not-found' })
    const missing = resolve(replaced, ref())
    expect(missing).toEqual({ status: 'invalid', reason: 'object-not-found' })
    expect(Object.isFrozen(missing)).toBe(true)
  }
})

test('F22–23 F29 unsafe unrelated objects and missing keys skip projection, valid world errors propagate', () => {
  const unsafe = a.createLand({ ...common(3), transform: frame('1e39'), layers: [primary, layer(5, 'Top', '0.01')] })
  const c = create([unsafe, board])
  expect(geometry(local(c, ref()))).toBe(rectangle.components[1].geometry)
  expect(world(c, ref(secondary.id, 'arc'))).toEqual({ status: 'invalid', reason: 'component-not-found' })
  expect(world(c, { kind: 'standard', objectId: id(4), componentKey: 'top' }).status).toBe('resolved')
  expect(() => world(c, ref())).toThrow(RangeError)
  expect(() => world(c, ref())).toThrow('Inexact shape dimension or displacement')
})

for (const item of [outline, board]) {
  test('F22 F25 continuous reference for ' + item.kind, () => {
    const objectId = item.common.id
    const reference = { kind: 'standard', objectId, componentKey: 'right' } as const
    const operations: Op[] = [
      { kind: 'renameObject', name: 'B' }, { kind: 'setObjectPosition', position: point('10', '20') },
      { kind: 'setObjectRotation', rotation: d('90') }, { kind: 'resizeObject', parameters: size('6') },
      { kind: 'setObjectVisible', visible: false }, { kind: 'setObjectLocked', locked: true },
    ]
    let c = all
    for (const op of operations) {
      c = update(c, objectId, op)
      expect(geometry(local(c, reference)).kind).toBe('line')
      expect(geometry(world(c, reference)).kind).toBe('line')
    }
    const edge = geometry(world(c, reference))
    expect(edge.kind === 'line' && g.pointsEqual(edge.start, point('11', '23'))).toBe(true)
  })
}

function near(actual: DecimalValue, expected: DecimalValue) {
  expect(actual.subtract(expected).abs().compare(d('1e-37'))).toBeLessThanOrEqual(0)
}

// Parent 90° takes (2,0) to (0,2). Child -60° gives a net 30°.
// Each cap center is one local unit from the origin for these 4×2 and 2×4 profiles.
const cos = d('0.8660254037844386467637231707529361834714')
const sin = d('0.5')
const caps = [
  ['right', '300', cos, sin], ['left', '120', d('0').subtract(cos), d('-0.5')],
  ['top', '30', d('-0.5'), cos], ['bottom', '210', sin, d('0').subtract(cos)],
] as const
for (const [direction, angle, dx, dy] of caps) {
  const dimensions = direction === 'top' || direction === 'bottom' ? size('2', '4') : size()
  for (const shape of [g.createOblong(dimensions), g.createDShape({ ...dimensions, direction })]) {
    test('F26 secondary ' + shape.kind + ' ' + direction + ' arc at 30 degrees', () => {
      const child = a.createPadstackLayer({ id: secondary.id, type: 'Top', shape, transform: frame('2', '0', '-60') })
      const c = create([a.createLand({ ...common(3), transform: frame('10', '20', '90'), layers: [primary, child] })])
      const reference = ref(child.id, direction)
      expect(geometry(local(c, reference)).kind).toBe('arc')
      const arc = geometry(world(c, reference))
      if (arc.kind !== 'arc') throw new Error('Expected cap')
      near(arc.center.x, d('10').add(dx))
      near(arc.center.y, d('22').add(dy))
      expect([arc.radius, arc.startAngle, arc.sweepAngle].map(String)).toEqual(['1', angle, '180'])
    })
  }
}

test('F27 primary ID survives Drill to Bottom and reorder, ninth layer rejected', () => {
  const changed = edit({ kind: 'setPadstackLayerType', layerId: primary.id, type: 'Bottom' })
  let c = edit({ kind: 'reorderPadstackLayers', ids: [secondary.id, primary.id] }, changed)
  const types = ['Drill', 'Internal', 'Soldermask_Top', 'Soldermask_Bottom', 'Pastemask_Top', 'Pastemask_Bottom'] as const
  types.forEach((type, i) => { c = edit({ kind: 'addPadstackLayer', layer: layer(i + 10, type) }, c) })
  expect(getLand(c).primaryLayerId).toBe(primary.id)
  expect(getLand(c).layers[1]).toMatchObject({ id: primary.id, type: 'Bottom' })
  expect(local(c, ref(primary.id)).status).toBe('resolved')
  expect(getLand(c).layers).toHaveLength(8)
  expect(() => edit({ kind: 'addPadstackLayer', layer: layer(20, 'Top') }, c)).toThrow('Invalid layer count')
})

test('F28 parent rotation and primary left compensation', () => {
  const moved = edit({ kind: 'setLandPosition', position: point('10', '20') })
  const offset = edit({ kind: 'setPadstackLayerLocalPosition', layerId: secondary.id, position: point('0.15') }, moved)
  const rotated = edit({ kind: 'setLandRotation', rotation: d('90') }, offset)
  const center = (c: ObjectCollection) => a.getPadstackLayerWorldTransform(getLand(c), secondary.id).position
  expect(g.pointsEqual(center(rotated), point('10', '20.15'))).toBe(true)
  const resized = edit({ kind: 'resizePadstackLayer', layerId: primary.id, parameters: size('6'), anchor: { x: 'left' } }, moved)
  expect(getLand(resized).transform.position.x.toString()).toBe('11')
  expect(center(resized).x.toString()).toBe('11.5')
})

test('PNV AC01–05 pin validation precedes locks and preserves collection identity on rejection', () => {
  const pad = { ...common(3), layers: [primary] }
  for (const input of [{}, { pinNumber: undefined }]) {
    expect(a.createLead({ ...standard(2), ...input }).pinNumber).toBe('')
    expect(a.createLand({ ...pad, ...input }).pinNumber).toBe('')
  }
  const ascii = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join('')
  const pin = lead(2, ascii)
  const stack = land(3, ascii)
  expect(pin.pinNumber).toBe(ascii)
  expect(stack.pinNumber).toBe(ascii)
  expect(a.setLeadPinNumber(pin, ascii)).toBe(pin)
  expect(a.setLandPinNumber(stack, ascii)).toBe(stack)
  const lockedPin = a.setObjectLocked(pin, true)
  const lockedStack = a.setObjectLocked(stack, true)
  expect(() => a.setLeadPinNumber(lockedPin, ascii)).toThrow(RangeError)
  expect(() => a.setLandPinNumber(lockedStack, ascii)).toThrow(RangeError)
  for (const pinNumber of ['A 1', 'Ω', '1\n']) {
    expect(() => lead(2, pinNumber)).toThrow(TypeError)
    expect(() => land(3, pinNumber)).toThrow(TypeError)
    expect(() => a.setLeadPinNumber(lockedPin, pinNumber)).toThrow(TypeError)
    expect(() => a.setLandPinNumber(lockedStack, pinNumber)).toThrow(TypeError)
    expect(() => update(all, id(2), { kind: 'setLeadPinNumber', pinNumber })).toThrow(TypeError)
    expect(() => edit({ kind: 'setLandPinNumber', pinNumber })).toThrow(TypeError)
    expect(find(all, id(2))).toBe(mixed[1])
    expect(find(all, id(3))).toBe(base)
  }
})
