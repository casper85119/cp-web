import { expect, test, vi } from 'vitest'
import { addCollectionObject, createObjectCollection, setObjectLocked, setObjectVisible, renameObject } from '@cp-web/application-core'
import { createObject, defaults, type CreateDraft } from '../apps/web/src/creation.ts'
import { build } from '../apps/web/src/samples.ts'
import { layerTypes } from '../apps/web/src/property.ts'

const empty = createObjectCollection([])
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
for (const kind of ['outline', 'lead', 'land', 'board'] as const) {
  for (const shape of ['rectangle', 'circle', 'oblong', 'dShape'] as const) {
    test('AC02/04/08–11/13/14 ' + kind + ' ' + shape, () => {
      const object = createObject(empty, {
        ...defaults, kind, shape, x: '-0.0001', y: '+2.125', rotation: '-90.125',
        radius: shape === 'circle' ? '1.75' : 'bad', width: shape === 'circle' ? '' : '2',
        pinNumber: kind === 'land' || kind === 'lead' ? '001aA!' : 'bad pin',
      })
      expect(addCollectionObject(empty, object).objects[0]).toBe(object)
      expect(object.kind).toBe(kind)
      expect(object.common).toMatchObject({ visible: true, locked: false, id: expect.stringMatching(uuid) })
      expect(object.common.name).toBe(shape[0].toUpperCase() + shape.slice(1) + '_1')
      if (kind === 'land' || kind === 'lead') expect(object).toHaveProperty('pinNumber', '001aA!')
      else expect(object).not.toHaveProperty('pinNumber')
      const placed = object.kind === 'land' ? object.layers[0].placedShape : object.placedShape
      const world = object.kind === 'land' ? object.transform : placed.transform
      expect([world.position.x, world.position.y, world.rotation].map(String)).toEqual(['-0.0001', '2.125', '269.875'])
      if (object.kind === 'land') {
        expect(object.layers).toHaveLength(1)
        expect(object.primaryLayerId).toMatch(uuid)
        expect(object.layers[0]).toMatchObject({ id: object.primaryLayerId, type: 'Top', visible: true, locked: false })
        const { position, rotation } = placed.transform
        expect([position.x, position.y, rotation].map(String)).toEqual(['0', '0', '0'])
      }
      expect(placed.shape.kind).toBe(shape)
      const params = Object.fromEntries(Object.entries(placed.shape.parameters).map(([k, v]) => [k, String(v)]))
      expect(params).toEqual(shape === 'circle' ? { radius: '1.75' } : shape === 'dShape'
        ? { width: '2', height: '1', direction: 'right' } : { width: '2', height: '1' })
    })
  }
}

test('AC05 local arcs and AC09 all layer types', () => {
  function arcs(input: Partial<CreateDraft>) {
    const o = createObject(empty, { ...defaults, ...input })
    if (o.kind !== 'outline') throw Error()
    return o.placedShape.shape.components.filter(c => c.geometry.kind === 'arc').map(c => c.key)
  }
  for (const direction of ['right', 'left', 'top', 'bottom'] as const)
    expect(arcs({ shape: 'dShape', direction, width: '1' })).toEqual([direction])
  expect(arcs({ shape: 'oblong' })).toEqual(['right', 'left'])
  expect(arcs({ shape: 'oblong', height: '3' })).toEqual(['bottom', 'top'])
  expect(layerTypes).toHaveLength(8)
  for (const layer of layerTypes) {
    const o = createObject(empty, { ...defaults, kind: 'land', layer })
    expect(o.kind === 'land' && o.layers[0].type).toBe(layer)
  }
})

test('AC06/12 invalid values and degenerate core shapes', () => {
  for (const width of ['', '0', '-1', '1e2', 'NaN', 'Infinity', '1.00000', '.5', ' 1'])
    expect(() => createObject(empty, { ...defaults, width })).toThrow()
  expect(() => createObject(empty, { ...defaults, shape: 'oblong', width: '1' })).toThrow()
  expect(() => createObject(empty, { ...defaults, shape: 'dShape', direction: 'top' })).toThrow()
  for (const pinNumber of ['a b', 'a\n', '\t', '０', 'a\0', '\x7f'])
    expect(() => createObject(empty, { ...defaults, kind: 'lead', pinNumber })).toThrow(/ASCII/)
})

test('AC07/11/12 hidden and locked names, gaps, exact pin namespaces', () => {
  const first = setObjectVisible(createObject(empty, defaults), false)
  const third = setObjectLocked(renameObject(createObject(empty, defaults), 'Rectangle_3'), true)
  let collection = createObjectCollection([first, third])
  expect(createObject(collection, defaults).common.name).toBe('Rectangle_2')
  for (const kind of ['lead', 'land'] as const) {
    expect(createObject(collection, { ...defaults, kind }).common.name).toBe('Rectangle_1')
    for (const pinNumber of ['', '', '01', '1', 'a', 'A'])
      collection = addCollectionObject(collection, createObject(collection, { ...defaults, kind, pinNumber }))
    expect(() => addCollectionObject(collection, createObject(collection, { ...defaults, kind, pinNumber: '01' }))).toThrow(RangeError)
  }
})

test('AC08 reject object and layer collisions and unavailable randomness', () => {
  const collection = build('IC Package')
  const land = collection.objects.find(o => o.kind === 'land')!
  const randomUUID = vi.fn()
  vi.stubGlobal('crypto', { randomUUID })
  try {
    randomUUID.mockReturnValueOnce(land.common.id)
    expect(() => addCollectionObject(collection, createObject(collection, defaults))).toThrow(/Duplicate object ID/)
    randomUUID.mockReturnValueOnce('10000000-0000-4000-8000-000000000000').mockReturnValueOnce(land.primaryLayerId)
    expect(() => addCollectionObject(collection, createObject(collection, { ...defaults, kind: 'land' }))).toThrow(/Duplicate padstack layer ID/)
    vi.stubGlobal('crypto', undefined)
    expect(() => createObject(empty, defaults)).toThrow(/UUID generation/)
  } finally { vi.unstubAllGlobals() }
})

test('AC06 decimal diagnostics preserve the field, exception class and cause', () => {
  for (const [width, ErrorType] of [['bad', TypeError], ['1.00001', RangeError]] as const) {
    const attempt = () => createObject(empty, { ...defaults, width })
    expect(attempt).toThrow(ErrorType)
    expect(attempt).toThrow(expect.objectContaining({
      message: expect.stringContaining('Width'), cause: expect.any(ErrorType),
    }))
  }
})
