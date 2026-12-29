import { expect, test } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import { createObjectId, point2D, type Lead, type Shape } from '@cp-web/domain-model'
import * as g from '@cp-web/geometry-core'
import * as a from '@cp-web/application-core'

const id = createObjectId('550e8400-e29b-41d4-a716-446655440000')
const size = (w = '4', h = '4') => ({ width: d(w), height: d(h) })
const point = (x = '0', y = '0') => point2D(d(x), d(y))
const square = g.createRectangle(size())
const place = (shape: Shape, x = '0', angle = '0') =>
  g.placeShape(shape, g.transform2D(point(x), d(angle)))
const input = { id, name: '00Ab', placedShape: place(square) }
const lead = a.createLead({ ...input, pinNumber: '001a' })
const locked = a.setObjectLocked(lead, true)
const factories = { outline: a.createOutline, lead: a.createLead, board: a.createBoard }
const directions = ['left', 'right', 'top', 'bottom'] as const

for (const [kind, make] of Object.entries(factories)) {
  for (const shape of [square, g.createCircle({ radius: d('2') }), g.createOblong(size('6')),
    g.createDShape({ ...size(), direction: 'top' })]) {
    test('AC01–04,07,09 ' + kind + ' / ' + shape.kind, () => {
      const placedShape = place(shape)
      const data = { ...input, placedShape }
      const entity = make(data)
      a.assertStandardObject(entity)
      expect(entity.kind).toBe(kind)
      expect(Reflect.ownKeys(entity).sort()).toEqual(kind === 'lead'
        ? ['common', 'kind', 'pinNumber', 'placedShape'] : ['common', 'kind', 'placedShape'])
      if (entity.kind === 'lead') expect(entity.pinNumber).toBe('')
      expect(entity.common).toEqual({ id, name: '00Ab', visible: true, locked: false })
      expect(entity.placedShape).toBe(placedShape)
      for (const part of [entity, entity.common, placedShape, placedShape.shape, placedShape.transform]) {
        expect(Object.isFrozen(part)).toBe(true)
      }
      expect(Object.isFrozen(data)).toBe(false)
      data.name = 'changed'
      expect(entity.common.name).toBe('00Ab')
      const other = make({ ...data, locked: true })
      expect(other.common.id).toBe(entity.common.id)
      expect(entity.common.locked).toBe(false)
      expect(other).not.toBe(entity)
    })
  }
}

test('AC03–05 explicit options, normalization, class and null prototype', () => {
  class Data {
    id = input.id
    name = input.name
    placedShape = input.placedShape
    pinNumber = ''
    visible = false
    locked = true
  }
  const entity = a.createLead(new Data())
  expect(entity.common).toEqual({ id, name: input.name, visible: false, locked: true })
  expect(entity.pinNumber).toBe('')
  const data = Object.assign(Object.create(null), input, { id: id.toUpperCase(), pinNumber: undefined,
    visible: undefined, locked: undefined })
  expect(a.createLead(data)).toEqual(a.createLead(input))
  for (const key of ['id', 'name', 'placedShape', 'visible', 'locked', 'pinNumber']) {
    expect(() => a.createLead({ ...input, [key]: null })).toThrow(TypeError)
  }
  for (const key of ['id', 'name', 'placedShape']) {
    expect(() => a.createLead({ ...input, [key]: undefined })).toThrow(TypeError)
  }
  for (const key of ['kind', 'common']) {
    expect(() => a.createLead({ ...input, [key]: undefined })).toThrow(TypeError)
  }
  for (const make of [a.createOutline, a.createBoard]) {
    const bad = { ...input, pinNumber: undefined }
    expect(() => make(bad)).toThrow(TypeError)
  }
  expect(() => a.createLead({ ...input, id: 'bad' as typeof id })).toThrow(TypeError)
  expect(() => a.createLead({ ...input, name: '' })).toThrow(TypeError)
  expect(() => a.createLead({ ...input, pinNumber: ' 1' })).toThrow(TypeError)
})

// A read trap distinguishes descriptor capture from a second property read.
function descriptors<T extends object>(data: T, accept: (data: T) => unknown) {
  let calls = 0
  const trap = () => { calls++; throw new Error('Unexpected read or write') }
  expect(() => accept(new Proxy(data, { get: trap, set: trap }))).not.toThrow()
  for (const bad of [null, [], 1, { ...data, extra: undefined }, { ...data, [Symbol()]: 1 }]) {
    expect(() => accept(bad as T)).toThrow(TypeError)
  }
  for (const key of Object.keys(data)) {
    for (const descriptor of [{ get: trap }, { set: trap }, { enumerable: false }]) {
      expect(() => accept(Object.defineProperty({ ...data }, key, descriptor))).toThrow(TypeError)
    }
    const inherited = Object.assign(Object.create(data), data)
    Reflect.deleteProperty(inherited, key)
    expect(() => accept(inherited)).toThrow(TypeError)
  }
  expect(calls).toBe(0)
  expect(Object.isFrozen(data)).toBe(false)
}

test('AC05,23 capture once, reject accessors, hidden, inherited and extra keys', () => {
  descriptors({ ...input, visible: true, locked: false, pinNumber: '01' }, a.createLead)
  descriptors({ ...point('2') }, p => a.setObjectPosition(lead, p))
  descriptors(size('6'), p => a.resizeObject(lead, p))
  const inherited = Object.assign(Object.create({ direction: 'left' }), size())
  expect(() => a.resizeObject(lead, inherited)).toThrow(TypeError)
  expect(() => a.resizeObject(lead, size(), null as never)).toThrow(TypeError)
  expect(() => a.resizeObject(lead, size(), { x: null } as never)).toThrow(TypeError)
  descriptors({ x: 'left', y: 'top' } as const, anchor => a.resizeObject(lead, size('6'), anchor))
  for (const key of ['id', 'name', 'placedShape']) {
    const bad = { ...input }
    Reflect.deleteProperty(bad, key)
    expect(() => a.createLead(bad)).toThrow(TypeError)
  }
})

test('AC06,08,25 reject reconstructed placements and entities before inspecting inputs', () => {
  const copies = (value: object) => [null, undefined, false, 1, 'x', {}, { ...value },
    Object.freeze({ ...value }), JSON.parse(JSON.stringify(value))]
  g.assertPlacedShape(lead.placedShape)
  for (const placedShape of copies(lead.placedShape)) {
    expect(() => g.assertPlacedShape(placedShape)).toThrow(TypeError)
    expect(() => a.createLead({ ...input, placedShape })).toThrow(TypeError)
  }
  const poison = new Proxy(size(), { ownKeys() { throw new Error('Input inspected') } })
  for (const copy of copies(lead)) {
    const bad = copy as Lead
    for (const call of [() => a.assertStandardObject(bad), () => a.renameObject(bad, input.name),
      () => a.setObjectVisible(bad, true), () => a.setObjectLocked(bad, false),
      () => a.setLeadPinNumber(bad, '001a'), () => a.setObjectPosition(bad, point()),
      () => a.setObjectRotation(bad, d('0')), () => a.resizeObject(bad, poison)]) {
      expect(call).toThrow(TypeError)
    }
  }
})

test('AC10–16 all seven edits share only unchanged children and preserve the source', () => {
  const original = JSON.stringify(lead)
  const edited = [a.renameObject(lead, 'new'), a.setObjectVisible(lead, false), locked,
    a.setLeadPinNumber(lead, '00B'), a.setObjectPosition(lead, point('1')),
    a.setObjectRotation(lead, d('30')), a.resizeObject(lead, size('8'))]
  expect(edited.map(e => e.common.name)).toEqual(['new', ...Array(6).fill(input.name)])
  expect(a.setLeadPinNumber(lead, '').pinNumber).toBe('')
  expect(edited[1].common.visible).toBe(false)
  expect(locked.common.locked).toBe(true)
  for (const [i, next] of edited.entries()) {
    expect(next).not.toBe(lead)
    expect(next.common === lead.common).toBe(i >= 3)
    expect(next.placedShape === lead.placedShape).toBe(i < 4)
    expect(next.kind).toBe('lead')
    expect(next.common.id).toBe(id)
    expect(next.pinNumber).toBe(i === 3 ? '00B' : '001a')
    expect(Object.isFrozen(next)).toBe(true)
    a.assertStandardObject(next)
    g.assertPlacedShape(next.placedShape)
  }
  for (const same of [a.renameObject(lead, input.name), a.setObjectVisible(lead, true),
    a.setObjectLocked(lead, false), a.setLeadPinNumber(lead, '001a'), a.setObjectPosition(lead, point()),
    a.setObjectRotation(lead, d('360')), a.setObjectRotation(lead, d('-360')), a.resizeObject(lead, size())]) {
    expect(same).toBe(lead)
    a.assertStandardObject(same)
  }
  expect(JSON.stringify(lead)).toBe(original)
  expect(lead.placedShape).toBe(input.placedShape)
})

test('AC10–13,25–29 validate before lock and lock before no-op', () => {
  expect(a.setObjectVisible(locked, false).common.visible).toBe(false)
  expect(a.setObjectLocked(locked, false)).toEqual(lead)
  expect(a.setObjectLocked(locked, true)).toBe(locked)
  expect(g.shapeWorldBounds(locked.placedShape).maxX.equals(d('2'))).toBe(true)
  for (const bad of [a.createBoard(input), a.createOutline(input)]) {
    expect(() => a.setLeadPinNumber(bad as unknown as Lead, '')).toThrow(TypeError)
  }
  for (const call of [() => a.renameObject(locked, ''), () => a.setLeadPinNumber(locked, ' bad'),
    () => a.setObjectVisible(locked, null as never), () => a.setObjectLocked(locked, 1 as never),
    () => a.setObjectPosition(locked, { ...point(), kind: 'vector' } as never),
    () => a.setObjectPosition(locked, { ...point(), x: 1 as never }),
    () => a.setObjectRotation(locked, 1 as never), () => a.resizeObject(locked, { width: d('1') } as never),
    () => a.resizeObject(locked, size(), { y: 'left' } as never)]) expect(call).toThrow(TypeError)
  for (const same of [true, false]) {
    const value = same ? '0' : '1'
    for (const call of [() => a.renameObject(locked, same ? input.name : 'new'),
      () => a.setLeadPinNumber(locked, same ? '001a' : 'B'), () => a.setObjectPosition(locked, point(value)),
      () => a.setObjectRotation(locked, d(value)), () => a.resizeObject(locked, same ? size() : size('8'))]) {
      expect(call).toThrow(RangeError)
    }
  }
})

test('AC17–19,22 absolute transforms, exact values and rotated anchors', () => {
  const moved = a.setObjectPosition(a.setObjectPosition(lead, point('1')), point('10', '20'))
  const turned = a.setObjectRotation(a.setObjectRotation(moved, d('45')), d('-270'))
  expect(turned.placedShape.transform.rotation.equals(d('90'))).toBe(true)
  expect(a.setObjectRotation(turned, d('450'))).toBe(turned)
  expect(a.setObjectPosition(moved, point('10.00000000000000000000000000000000000000001', '20'))).not.toBe(moved)
  const anchor = { x: 'left', y: 'bottom' } as const
  const resized = a.resizeObject(turned, size('8', '6'), anchor)
  // Local (2,1) rotates to (-1,2).
  expect(g.pointsEqual(resized.placedShape.transform.position, point('9', '22'))).toBe(true)
  const direct = g.resizeShape(turned.placedShape, size('8', '6'), anchor)
  expect(JSON.stringify(resized.placedShape)).toBe(JSON.stringify(direct))
  for (const axes of [undefined, {}, { x: undefined, y: undefined }]) {
    expect(g.pointsEqual(a.resizeObject(moved, size('6'), axes).placedShape.transform.position, point('10', '20'))).toBe(true)
  }
  const circle = a.createBoard({ ...input, placedShape: place(g.createCircle({ radius: d('2') })) })
  expect(a.setObjectRotation(circle, d('90'))).not.toBe(circle)
  expect(a.setObjectRotation(circle, d('-90')).placedShape.transform.rotation.equals(d('270'))).toBe(true)
  expect(a.resizeObject(circle, { radius: d('2') })).toBe(circle)
  expect(g.shapeWorldBounds(a.resizeObject(circle, { radius: d('3') }).placedShape).maxX.equals(d('3'))).toBe(true)
  expect(() => a.resizeObject(circle, size())).toThrow(TypeError)
})

test('AC19–20,27 preserve oblong axes and all local DShape directions', () => {
  for (const [w, h] of [['6', '4'], ['4', '6']]) {
    const oblong = a.createOutline({ ...input, placedShape: place(g.createOblong(size(w, h))) })
    expect(a.resizeObject(oblong, size(w, h))).toBe(oblong)
    expect(a.resizeObject(oblong, size(w === '6' ? '8' : '3', h)).placedShape.shape.kind).toBe('oblong')
    expect(() => a.resizeObject(a.setObjectLocked(oblong, true), size(h, w))).toThrow('Locked oblong orientation')
  }
  for (const direction of directions) {
    const params = { ...size(), direction }
    const body = a.createOutline({ ...input, placedShape: place(g.createDShape(params)) })
    expect(a.resizeObject(body, params)).toBe(body)
    expect(a.resizeObject(body, { ...size('6', '6'), direction }).placedShape.shape.parameters)
      .toMatchObject({ direction })
    expect(() => a.resizeObject(body, size())).toThrow(TypeError)
    expect(() => a.resizeObject(body, { ...params, direction: direction === 'top' ? 'bottom' : 'top' }))
      .toThrow('Locked DShape direction')
  }
})

test('AC24,27,29–31 geometry precision failure precedes lock and leaves source registered', () => {
  const placedShape = place(square, '1e39', '30')
  const entity = a.createLead({ ...input, placedShape, locked: true })
  const before = JSON.stringify(entity)
  const params = size('8')
  const anchor = { x: 'left' } as const
  const error = new RangeError('Lost anchor displacement precision')
  expect(() => g.resizeShape(placedShape, params, anchor)).toThrow(error)
  expect(() => a.resizeObject(entity, params, anchor)).toThrow(error)
  expect(() => a.resizeObject(entity, size('0'))).toThrow('Expected a positive dimension')
  expect(entity.placedShape).toBe(placedShape)
  expect(JSON.stringify(entity)).toBe(before)
  a.assertStandardObject(entity)
  g.assertPlacedShape(placedShape)
})
