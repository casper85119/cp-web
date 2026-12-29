import { expect, test } from 'vitest'
import {
  createComponentReference as create, equalComponentReferences as equal, type ComponentReference,
} from '@cp-web/domain-model'

const objectId = '550e8400-e29b-41d4-a716-446655440000'
const layerId = '550e8400-e29b-41d4-8716-446655440001'
const standard = { kind: 'standard', objectId, componentKey: 'right' }
const land = { ...standard, kind: 'land', layerId }

test('E02 E08 canonical snapshots round trip without entities or property reads', () => {
  for (const record of [standard, land]) {
    const input = { ...record, objectId: objectId.toUpperCase() }
    const ref = create(new Proxy(input, { get() { throw new Error('Unexpected property read') } }))
    expect(ref).toStrictEqual(record)
    expect(ref).not.toBe(input)
    expect(Object.isFrozen(ref)).toBe(true)
    expect(Object.isFrozen(input)).toBe(false)
    expect(input.objectId).toBe(objectId.toUpperCase())
    expect(create(JSON.parse(JSON.stringify(ref)))).toStrictEqual(record)
  }
})

test('E03 E04 strict UUID, kind and key', () => {
  for (const value of [null, 5, '', ' ' + objectId, objectId + '\n', objectId.replace('41d4', '11d4'),
    objectId.replace('a716', 'c716')]) {
    expect(() => create({ ...standard, objectId: value })).toThrow(TypeError)
    expect(() => create({ ...land, layerId: value })).toThrow(TypeError)
  }
  for (const value of [null, 'Right', 'right ', 'toString', 1, ['arc'], 'LAND', 'standard ']) {
    expect(() => create({ ...land, kind: value })).toThrow(TypeError)
    expect(() => create({ ...standard, componentKey: value })).toThrow(TypeError)
  }
})

test('E05 E06 exact own data fields only, no accessor execution', () => {
  let calls = 0
  const trap = () => { calls++ }
  for (const input of [null, undefined, false, 1, 'land', Symbol(), [], Object.assign([], standard),
    { ...standard, layerId: undefined }, Object.assign(Object.create({ layerId }), standard),
    { ...land, index: 0 }, { ...land, [Symbol()]: true }, Object.defineProperty({ ...land }, 'extra', { value: 0 })]) {
    expect(() => create(input)).toThrow(TypeError)
  }
  for (const record of [standard, land]) {
    for (const key of Object.keys(record)) {
      const partial = { ...record }
      Reflect.deleteProperty(partial, key)
      expect(() => create(partial)).toThrow(TypeError)
      expect(() => create(Object.assign(Object.create(record), partial))).toThrow(TypeError)
      for (const descriptor of [{ get: trap }, { set: trap }, { enumerable: false }]) {
        expect(() => create(Object.defineProperty({ ...record }, key, descriptor))).toThrow(TypeError)
      }
    }
  }
  expect(calls).toBe(0)
})

test('E07 compare both validated identities independently of property order', () => {
  const ref = create(land)
  const external = { componentKey: 'right', layerId: layerId.toUpperCase(),
    objectId: objectId.replace('e', 'E'), kind: 'land' } as const
  expect(equal(ref, external as ComponentReference)).toBe(true)
  expect(equal(create(standard), create(standard))).toBe(true)
  for (const other of [standard, { ...land, objectId: layerId }, { ...land, layerId: objectId },
    { ...land, componentKey: 'left' }]) expect(equal(ref, create(other))).toBe(false)
  const bad = { ...standard, layerId: undefined }
  expect(() => equal(ref, bad as never)).toThrow(TypeError)
  expect(() => equal(bad as never, ref)).toThrow(TypeError)
})
