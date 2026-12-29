import { expect, expectTypeOf, test } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import {
  createComponentReference as create, createObjectId, createPadstackLayerId, point2D,
  type ComponentReference, type LandComponentReference, type StandardComponentReference,
  type Shape, type ShapeComponentKey, type ShapeComponent,
} from '@cp-web/domain-model'
import * as a from '@cp-web/application-core'
import * as g from '@cp-web/geometry-core'

const local = a.resolveLocalComponent
const world = a.resolveWorldComponent
const objectId = createObjectId('550e8400-e29b-41d4-a716-446655440000')
const primary = createPadstackLayerId('550e8400-e29b-41d4-a716-446655440001')
const secondary = createPadstackLayerId('550e8400-e29b-41d4-a716-446655440002')
const other = createPadstackLayerId('550e8400-e29b-41d4-a716-446655440003')
const common = { id: objectId, name: 'A' }
const point = (x: string, y: string) => point2D(d(x), d(y))
const frame = (x = '0', y = '0', angle = '0') => g.transform2D(point(x, y), d(angle))
const size = (width = '6', height = '4') => ({ width: d(width), height: d(height) })
const rectangle = g.createRectangle(size())
const circle = g.createCircle({ radius: d('2') })
const oblong = g.createOblong(size())
const sides = ['bottom', 'right', 'top', 'left'] as const
const shapes = [rectangle, circle, oblong, g.createDShape({ ...size(), direction: 'right' })]
const standard = (componentKey: ShapeComponentKey = 'right') => create({ kind: 'standard', objectId, componentKey })
const layerRef = (layerId = primary, componentKey: ShapeComponentKey = 'right') =>
  create({ kind: 'land', objectId, layerId, componentKey })
const top = a.createPadstackLayer({ id: primary, type: 'Top', shape: rectangle })
const bottom = a.createPadstackLayer({ id: secondary, type: 'Bottom', shape: oblong, transform: frame('2') })
const land = a.createLand({ ...common, layers: [top, bottom] })
const lead = a.createLead({ ...common, placedShape: g.placeShape(rectangle, frame()) })

function resolved(result: a.ComponentReferenceResolution) {
  expect(Object.isFrozen(result)).toBe(true)
  if (result.status !== 'resolved') throw new Error(result.reason)
  expect(Object.isFrozen(result.component)).toBe(true)
  expect(Object.isFrozen(result.component.geometry)).toBe(true)
  return result.component
}

function checkKeys(shape: Shape, check: (key: ShapeComponentKey) => void) {
  if (shape.kind === 'circle') check('arc')
  else sides.forEach(check)
}

function checkPair(shape: Shape, key: ShapeComponentKey, pair: a.ComponentReferenceResolution[]) {
  const original = shape.components.find(item => item.key === key)
  expect(resolved(pair[0])).toBe(original)
  for (const result of pair) {
    const component = resolved(result)
    expect(component.key).toBe(key)
    const curved = key === 'arc' || (shape.kind === 'oblong' && (key === 'left' || key === 'right')) ||
      (shape.kind === 'dShape' && shape.parameters.direction === key)
    expect(component.geometry.kind).toBe(curved ? 'arc' : 'line')
  }
}

for (const shape of shapes) {
  for (const factory of [a.createOutline, a.createLead, a.createBoard]) {
    const entity = factory({ ...common, placedShape: g.placeShape(shape, frame('10', '20', '90')) })
    test('E15 E18 ' + entity.kind + ' / ' + shape.kind, () => {
      checkKeys(shape, key => {
        const ref = standard(key)
        checkPair(shape, key, [local(entity, ref), world(entity, ref)])
      })
    })
  }
  for (const type of ['Top', 'Bottom', 'Soldermask_Top', 'Soldermask_Bottom',
    'Pastemask_Top', 'Pastemask_Bottom', 'Internal', 'Drill'] as const) {
    test('E16 E18 ' + type + ' / ' + shape.kind, () => {
      const layer = a.createPadstackLayer({ id: primary, type, shape })
      const value = a.createLand({ ...common, layers: [layer], transform: frame('1', '2', '90') })
      checkKeys(shape, key => {
        const ref = layerRef(primary, key)
        checkPair(shape, key, [local(value, ref), world(value, ref)])
      })
    })
  }
}

test('E17 oblong axes and all DShape caps retain directional keys', () => {
  const vertical = g.createOblong(size('4', '6'))
  for (const shape of [vertical, oblong, ...sides.map(direction => g.createDShape({ ...size(), direction }))]) {
    const entity = a.createBoard({ ...common, placedShape: g.placeShape(shape, frame('1', '3', '90')) })
    for (const key of sides) {
      const cap = shape.kind === 'dShape' ? shape.parameters.direction === key :
        shape === vertical ? key === 'top' || key === 'bottom' : key === 'left' || key === 'right'
      for (const read of [local, world]) {
        const component = resolved(read(entity, standard(key)))
        expect(component.key).toBe(key)
        expect(component.geometry.kind).toBe(cap ? 'arc' : 'line')
      }
    }
  }
})

test('E09 E14 E32 provenance before snapshot, malformed input before mismatch', () => {
  const ref = layerRef()
  const before = JSON.stringify([land, ref])
  const trap = () => { throw new Error('unexpected read') }
  for (const read of [local, world]) {
    for (const fake of [{ ...lead }, Object.freeze({ ...land }), JSON.parse(JSON.stringify(land))]) {
      expect(() => read(fake, new Proxy(ref, { getOwnPropertyDescriptor: trap }))).toThrow(TypeError)
    }
    const external = { ...ref, objectId: objectId.toUpperCase(), layerId: primary.toUpperCase() }
    const result = read(land, new Proxy(external, { get: trap }) as ComponentReference)
    resolved(result)
    expect(Object.isFrozen(external)).toBe(false)
    expect(() => read(lead, { ...ref, objectId: 'bad' } as never)).toThrow(TypeError)
    expect(() => read(land, Object.defineProperty({ ...ref }, 'layerId', { get: trap }))).toThrow(TypeError)
    expect(() => read(land, { ...standard(), extra: true } as never)).toThrow(TypeError)
    resolved(read(land, ref))
  }
  expect(JSON.stringify([land, ref])).toBe(before)
})

test('E10–14 E29 ordered identity failures for matching geometry and missing keys', () => {
  const clone = a.createLead({ ...common, id: createObjectId(other), placedShape: lead.placedShape })
  for (const read of [local, world]) {
    for (const [object, ref, reason] of [
      [clone, standard(), 'object-id-mismatch'], [clone, layerRef(other, 'arc'), 'object-id-mismatch'],
      [lead, layerRef(other), 'object-kind-mismatch'], [land, standard(), 'object-kind-mismatch'],
      [land, layerRef(other, 'arc'), 'layer-not-found'], [land, layerRef(primary, 'arc'), 'component-not-found'],
      [a.createOutline({ ...common, placedShape: g.placeShape(circle, frame()) }), standard(), 'component-not-found'],
    ] as const) {
      const result = read(object, ref)
      expect(result).toStrictEqual({ status: 'invalid', reason })
      expect(Object.isFrozen(result)).toBe(true)
    }
  }
})

test('E19 E21–23 standard right edge remains right after 90 degrees and resize', () => {
  const ref = standard()
  const moved = a.setObjectPosition(lead, point('10', '20'))
  const turned = a.setObjectRotation(moved, d('90'))
  const grown = a.resizeObject(turned, size('8'))
  const renamed = a.renameObject(grown, 'B')
  const pinned = a.setLeadPinNumber(renamed, '001')
  const hidden = a.setObjectVisible(pinned, false)
  const locked = a.setObjectLocked(hidden, true)
  for (const [entity, x, y] of [[lead, '3', '-2'], [moved, '13', '18'], [turned, '12', '23'],
    [grown, '12', '24'], [renamed, '12', '24'], [pinned, '12', '24'], [hidden, '12', '24'],
    [locked, '12', '24']] as const) {
    const { key, geometry } = resolved(world(entity, ref))
    expect(key).toBe('right')
    if (geometry.kind !== 'line') throw new Error('Expected right edge')
    expect(g.pointsEqual(geometry.start, point(x, y))).toBe(true)
  }
  const edge = resolved(local(locked, ref)).geometry
  expect(edge.kind === 'line' && g.pointsEqual(edge.start, point('4', '-2'))).toBe(true)
})

test('E20 E22 E24–26 composed arc and anchored edits follow IDs after reorder', () => {
  const main = layerRef()
  const ref = layerRef(secondary)
  const moved = a.setLandPosition(land, point('10', '20'))
  const turned = a.setLandRotation(moved, d('90'))
  const shifted = a.setPadstackLayerLocalPosition(turned, secondary, point('3', '1'))
  const rotated = a.setPadstackLayerLocalRotation(shifted, secondary, d('90'))
  const grown = a.resizePadstackLayer(rotated, primary, size('8'), { x: 'left' })
  const resized = a.resizePadstackLayer(grown, secondary, size('8'), { x: 'left' })
  const typed = a.setPadstackLayerType(resized, secondary, 'Drill')
  const sorted = a.reorderPadstackLayers(typed, [secondary, primary])
  const named = a.setLandPinNumber(a.renameObject(sorted, 'C'), '2')
  const hidden = a.setObjectVisible(a.setPadstackLayerVisible(named, secondary, false), false)
  const locked = a.setObjectLocked(a.setPadstackLayerLocked(hidden, secondary, true), true)
  for (const [value, x, y] of [[land, '3', '0'], [moved, '13', '20'], [turned, '10', '23'],
    [shifted, '9', '24'], [rotated, '8', '23'], [grown, '8', '24'], [resized, '6', '24'],
    [typed, '6', '24'], [sorted, '6', '24'], [named, '6', '24'], [hidden, '6', '24'], [locked, '6', '24']] as const) {
    const arc = resolved(world(value, ref)).geometry
    if (arc.kind !== 'arc') throw new Error('Expected oblong cap')
    expect(g.pointsEqual(arc.center, point(x, y))).toBe(true)
    expect(arc.radius.equals(d('2'))).toBe(true)
    expect(resolved(local(value, main)).geometry.kind).toBe('line')
  }
  const edge = resolved(world(locked, main)).geometry
  expect(edge.kind === 'line' && g.pointsEqual(edge.start, point('12', '25'))).toBe(true)
  const cap = resolved(local(locked, ref)).geometry
  expect(cap.kind === 'arc' && g.pointsEqual(cap.center, point('2', '0'))).toBe(true)
})

test('E27 E28 deletion invalidates only newer snapshots and never relinks', () => {
  const ref = layerRef(secondary)
  const removed = a.removePadstackLayer(land, secondary)
  const replacement = a.createPadstackLayer({ id: other, type: 'Bottom', shape: oblong, transform: frame('2') })
  const rebuilt = a.addPadstackLayer(removed, replacement)
  for (const read of [local, world]) {
    for (const value of [removed, rebuilt]) {
      expect(read(value, ref)).toStrictEqual({ status: 'invalid', reason: 'layer-not-found' })
    }
    resolved(read(land, ref))
    resolved(read(rebuilt, layerRef(other)))
  }
})

test('E30 E31 local identity survives unsafe world composition, invalid keys skip it', () => {
  const layer = a.createPadstackLayer({ id: secondary, type: 'Bottom', shape: circle, transform: frame('0.01') })
  const unsafe = a.createLand({ ...common, layers: [top, layer], transform: frame('1e39') })
  const ref = layerRef(secondary, 'arc')
  const before = JSON.stringify([unsafe, ref])
  expect(resolved(local(unsafe, ref))).toBe(circle.components[0])
  expect(() => world(unsafe, ref)).toThrow(RangeError)
  expect(() => world(unsafe, ref)).toThrow('Inexact shape dimension or displacement')
  expect(world(unsafe, layerRef(secondary))).toStrictEqual({ status: 'invalid', reason: 'component-not-found' })
  expect(JSON.stringify([unsafe, ref])).toBe(before)
})

test('E31 another edge collapses while the requested vertical edge is representable', () => {
  const entity = a.createOutline({ ...common, placedShape: g.placeShape(rectangle, frame('1e50')) })
  const ref = standard()
  expect(resolved(local(entity, ref)).geometry.kind).toBe('line')
  expect(() => world(entity, ref)).toThrow('Coincident line endpoints')
  expect(world(entity, standard('arc'))).toStrictEqual({ status: 'invalid', reason: 'component-not-found' })
})

test('E01 E33 public reference and resolution types', () => {
  expectTypeOf<ComponentReference>().toEqualTypeOf<StandardComponentReference | LandComponentReference>()
  expectTypeOf(local).returns.toEqualTypeOf<a.ComponentReferenceResolution>()
  expectTypeOf(world).returns.toEqualTypeOf<a.ComponentReferenceResolution>()
  expectTypeOf(resolved).returns.toEqualTypeOf<ShapeComponent>()
})

// Compile-only negative tests.
// @ts-expect-error private descriptor helper
export type { field } from '@cp-web/domain-model'
// @ts-expect-error private resolver
export type { resolve } from '@cp-web/application-core'
export function immutable(ref: ComponentReference, result: a.ComponentReferenceResolution) {
  // @ts-expect-error readonly reference
  ref.componentKey = 'top'
  // @ts-expect-error readonly resolution
  result.status = 'invalid'
  // @ts-expect-error a standard reference cannot specify a layer
  local(land, { kind: 'standard', objectId, layerId: secondary, componentKey: 'arc' })
  // @ts-expect-error a land reference must specify a layer
  local(land, { kind: 'land', objectId, componentKey: 'arc' })
}
