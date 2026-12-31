import { expect, expectTypeOf, test } from 'vitest'
import {
  createObjectId, createPadstackLayerId, generateDefaultObjectName, validateObjectName, validatePinNumber,
  createObjectCommonFields as create, renameObjectCommonFields as rename,
  setObjectCommonFieldsVisible as show, setObjectCommonFieldsLocked as lock,
  validateUniqueObjectIds, validateUniquePadstackLayerIds, validateUniquePinNumbers,
  type ObjectKind, type ObjectId, type PadstackLayerId, type ObjectCommonFields, type ObjectCommonFieldsInput,
} from '@cp-web/domain-model'

const uuid = '550e8400-e29b-41d4-a716-446655440000'
const second = '550e8400-e29b-41d4-a716-446655440001'
const upper = uuid.toUpperCase()
const id = createObjectId(uuid)
const name = '接腳 01'
const input = { id, name }
const fields = create(input)

test('AC01–02,08,17 public types and independent string brands', () => {
  expectTypeOf<ObjectKind>().toEqualTypeOf<'outline' | 'lead' | 'land' | 'board'>()
  expectTypeOf(createObjectId).returns.toEqualTypeOf<ObjectId>()
  expectTypeOf(createPadstackLayerId).returns.toEqualTypeOf<PadstackLayerId>()
  expectTypeOf<ObjectId>().toExtend<string>()
  expectTypeOf<PadstackLayerId>().toExtend<string>()
  expectTypeOf<string>().not.toExtend<ObjectId>()
  expectTypeOf<string>().not.toExtend<PadstackLayerId>()
  expectTypeOf<ObjectId>().not.toExtend<PadstackLayerId>()
  expectTypeOf<PadstackLayerId>().not.toExtend<ObjectId>()
  expectTypeOf(fields).toEqualTypeOf<Readonly<{ id: ObjectId, name: string, visible: boolean, locked: boolean }>>()
  expectTypeOf<ObjectCommonFieldsInput>().toEqualTypeOf<Readonly<{
    id: ObjectId, name: string, visible?: boolean | undefined, locked?: boolean | undefined
  }>>()
})

for (const make of [createObjectId, createPadstackLayerId]) {
  test('AC03 canonical UUID v4: ' + make.name, () => {
    for (const value of [uuid, upper, '550e8400-E29B-41d4-A716-446655440000']) expect(make(value)).toBe(uuid)
    for (const v of '89abAB') expect(make(uuid.replace('-a', '-' + v))).toBe(uuid.replace('-a', '-' + v.toLowerCase()))
  })

  test('AC03,16 reject malformed or coerced IDs: ' + make.name, () => {
    for (const bad of [
      uuid.replace('-4', '-1'), uuid.replace('-4', '-7'), '00000000-0000-0000-0000-000000000000',
      uuid.replace('-a', '-7'), uuid.replace('-a', '-c'), 'g' + uuid.slice(1), '５' + uuid.slice(1),
      uuid.replaceAll('-', ''), uuid.replace('-', '--'), '{' + uuid + '}', 'urn:uuid:' + uuid,
      ' ' + uuid, uuid + ' ', uuid + '\n', '', 1, null, undefined, [uuid], { toString: () => uuid },
    ]) expect(() => make(bad)).toThrow(TypeError)
  })
}

test('AC04,06 names preserve case, punctuation, whitespace and Unicode', () => {
  for (const value of ['Rectangle_1', 'rectangle_1', '001', 'Body Rectangle', '接腳 1', 'Lead-A/1',
    'A1', 'a1', '01', '1', 'EP', 'A/1', 'A 1', '接腳1', 'e\u0301', 'x'.repeat(10000)]) {
    expect(validateObjectName(value)).toBeUndefined()
    if (value.includes(' ') || ['接腳1', 'e\u0301'].includes(value)) {
      expect(() => validatePinNumber(value)).toThrow(TypeError)
    } else expect(validatePinNumber(value)).toBeUndefined()
    expect(create({ id, name: value }).name).toBe(value)
  }
  expect(() => validateObjectName('')).toThrow(TypeError)
  expect(validatePinNumber('')).toBeUndefined()
})

test('AC04,06,16 reject whitespace edges, controls and non-strings without coercion', () => {
  for (const value of [' ', ' A1', 'A1 ', '　', 'A1\u00a0', 'A\t1', 'A\n1', 'A\r1', 'A\0B',
    'A\u007fB', 'A\u009fB', 0, false, null, undefined, ['A1'], {}]) {
    expect(() => validateObjectName(value)).toThrow(TypeError)
    expect(() => validatePinNumber(value)).toThrow(TypeError)
  }
})

test('AC05 sequence belongs to the caller group and uses the first exact gap', () => {
  expect(generateDefaultObjectName('circle', [])).toBe('Circle_1')
  expect(generateDefaultObjectName('oblong', [])).toBe('Oblong_1')
  expect(generateDefaultObjectName('dShape', [])).toBe('DShape_1')
  const first = 'Rectangle_1'
  const available = (names: readonly string[]) => generateDefaultObjectName('rectangle', names)
  expect(available([])).toBe(first)
  expect(available([first])).toBe('Rectangle_2')
  expect(available([first, first])).toBe('Rectangle_2')
  expect(available(['rectangle_1', 'Rectangle_01', 'Circle_1'])).toBe(first)
  const names = Object.freeze([first, 'Rectangle_2', 'Rectangle_4'])
  expect(available(names)).toBe('Rectangle_3')
  expect(available([first, 'Rectangle_3'])).toBe('Rectangle_2')
  expect(available(names.slice(1))).toBe(first)
  expect(names).toEqual([first, 'Rectangle_2', 'Rectangle_4'])
})

test('AC05 OBJ-D19-A9 reject the entire invalid names array before searching', () => {
  for (const kind of ['outline', 'toString', '__proto__', ['circle'], null]) {
    expect(() => generateDefaultObjectName(kind as 'circle', [])).toThrow(TypeError)
  }
  for (const names of [['Circle_3', ' bad'], ['Circle_1', 'Circle_1', ''], ['x', null], [1],
    ['x\ny'], Array(1), 'Circle_1', null]) {
    expect(() => generateDefaultObjectName('circle', names as string[])).toThrow(TypeError)
  }
})

test('AC07–08 required fields, canonical storage, defaults and input isolation', () => {
  const original = { id: upper as ObjectId, name, locked: undefined, visible: undefined }
  expect(create(original)).toEqual({ id, name, visible: true, locked: false })
  expect(original).toEqual({ id: upper, name, locked: undefined, visible: undefined })
  expect(Object.isFrozen(original)).toBe(false)
  expect(fields).toEqual({ id, name, visible: true, locked: false })
  expect(create({ ...input, visible: false, locked: true })).toEqual({ id, name, visible: false, locked: true })
  expect(create({ ...input, visible: true, locked: false })).toEqual(fields)
  expect(Object.isFrozen(fields)).toBe(true)
  expect(Reflect.set(fields, 'id', createObjectId(second))).toBe(false)
})

test('AC07,16 validate untrusted factory inputs, including forged brands', () => {
  for (const bad of [null, undefined, [], {}, { id }, { name }, { id: 'invalid' as ObjectId, name },
    { id, name: '' }, { id, name: 1 }]) {
    expect(() => create(bad as ObjectCommonFieldsInput)).toThrow(TypeError)
  }
  for (const value of [null, 0, 1, 'false', {}, []]) {
    for (const key of ['visible', 'locked']) {
      expect(() => create({ ...input, [key]: value })).toThrow(TypeError)
    }
  }
})

test('AC09–10 only a valid no-op returns the same instance', () => {
  for (const [next, patch] of [
    [rename(fields, 'new'), { name: 'new' }], [show(fields, false), { visible: false }],
    [lock(fields, true), { locked: true }],
  ] as const) {
    expect(next).not.toBe(fields)
    expect(Object.isFrozen(next)).toBe(true)
    expect(next).toEqual({ ...fields, ...patch })
  }
  expect(rename(fields, name)).toBe(fields)
  expect(show(fields, true)).toBe(fields)
  expect(lock(fields, false)).toBe(fields)
  expect(fields).toEqual({ id, name, visible: true, locked: false })
})

test('AC11,16 validate before lock, lock before no-op, visibility and unlocking remain available', () => {
  const locked = lock(fields, true)
  for (const candidate of [name, 'new']) expect(() => rename(locked, candidate)).toThrow(RangeError)
  expect(() => rename(locked, ' bad')).toThrow(TypeError)
  for (const value of [null, undefined, 'true', 1]) {
    for (const set of [show, lock]) {
      // @ts-expect-error JavaScript callers can pass invalid boolean values.
      expect(() => set(locked, value)).toThrow(TypeError)
    }
  }
  expect(show(locked, true)).toBe(locked)
  expect(lock(locked, true)).toBe(locked)
  expect(show(locked, false)).toEqual({ ...locked, visible: false })
  expect(lock(locked, false)).toEqual(fields)
  expect(locked).toEqual({ ...fields, locked: true })
})

test('AC09–11 OBJ-D19-A8 accept external frozen data and preserve all four properties', () => {
  const external = Object.freeze({ ...fields })
  expect(external).not.toBe(fields)
  expect(rename(external, name)).toBe(external)
  expect(show(external, true)).toBe(external)
  expect(lock(external, false)).toBe(external)
  for (const [next, patch] of [
    [rename(external, 'Body'), { name: 'Body' }], [show(external, false), { visible: false }],
    [lock(external, true), { locked: true }],
  ] as const) {
    expect(next).not.toBe(external)
    expect(Object.isFrozen(next)).toBe(true)
    expect(next).toEqual({ ...fields, ...patch })
  }
  expect(external).toEqual(fields)
  expect(() => rename(Object.freeze({ ...fields, locked: true }), name)).toThrow(RangeError)
})

const fieldKeys = ['id', 'name', 'visible', 'locked'] as const

test('OBJ-D19-A10 factory and updates produce four enumerable own data properties', () => {
  for (const result of [fields, rename(fields, 'Body'), show(fields, false), lock(fields, true)]) {
    expect(Object.isFrozen(result)).toBe(true)
    expect(Reflect.ownKeys(result)).toHaveLength(fieldKeys.length)
    for (const key of fieldKeys) {
      expect(Object.getOwnPropertyDescriptor(result, key)).toMatchObject({
        enumerable: true, value: result[key],
      })
    }
  }
})

for (const key of fieldKeys) {
  test('OBJ-D19-A10 reject non-enumerable ' + key + ' before no-op or change', () => {
    const source = Object.freeze(Object.defineProperty({ ...fields }, key, { enumerable: false }))
    const before = Object.getOwnPropertyDescriptors(source)
    for (const value of [name, 'Body']) expect(() => rename(source, value)).toThrow(TypeError)
    for (const value of [true, false]) {
      expect(() => show(source, value)).toThrow(TypeError)
      expect(() => lock(source, value)).toThrow(TypeError)
    }
    expect(Object.getOwnPropertyDescriptors(source)).toEqual(before)
    expect(Object.getOwnPropertyDescriptor(source, key)?.enumerable).toBe(false)
  })
}

test('AC09–11,16 reject forged update sources before no-op without invoking accessors', () => {
  let reads = 0
  const accessor = Object.freeze({ ...fields, get name() { reads++; return name } })
  for (const source of [
    null, undefined, Object.freeze([]), { ...fields }, accessor,
    Object.freeze(Object.defineProperty({ ...fields }, 'name', { set() { reads++ } })),
    Object.freeze(Object.defineProperty({ ...fields }, 'extra', { value: 1 })), Object.freeze({ ...input, visible: true }),
    Object.freeze({ ...fields, id: upper }), Object.freeze({ ...fields, id: 'bad' }),
    Object.freeze({ ...fields, visible: undefined }), Object.freeze({ ...fields, locked: 0 }),
    Object.freeze({ ...fields, name: '' }), Object.freeze({ ...fields, kind: 'lead' }),
    Object.freeze({ ...fields, [Symbol()]: 1 }), Object.freeze(Object.create(fields)),
  ]) {
    const bad = source as ObjectCommonFields
    expect(() => rename(bad, name)).toThrow(TypeError)
    expect(() => show(bad, true)).toThrow(TypeError)
    expect(() => lock(bad, false)).toThrow(TypeError)
  }
  expect(reads).toBe(0)
})

function checkIds<T extends string>(make: (raw: unknown) => T, validate: (ids: readonly T[]) => void) {
  const ids = Object.freeze([make(uuid), make(second)])
  validate([])
  validate([make(uuid)])
  validate(ids)
  validate(ids)
  expect(ids).toEqual([uuid, second])
  expect(() => validate([make(uuid), make(uuid)])).toThrow(RangeError)
  expect(() => validate([make(uuid), upper as T])).toThrow(RangeError)
  expect(() => validate(['bad' as T])).toThrow(TypeError)
  expect(() => validate([make(uuid), upper as T, 'bad' as T])).toThrow(TypeError)
  expect(() => validate(Array(1))).toThrow(TypeError)
}

test('AC12–13,15–16 ID uniqueness in independent namespaces after normalization', () => {
  checkIds(createObjectId, validateUniqueObjectIds)
  checkIds(createPadstackLayerId, validateUniquePadstackLayerIds)
})

test('AC14–16 pin uniqueness per group after complete validation', () => {
  const group = Object.freeze(['', '', 'A1', 'a1', '01', '1', 'E+', 'e+'])
  validateUniquePinNumbers([])
  validateUniquePinNumbers(group)
  validateUniquePinNumbers(['A1'])
  expect(() => validateUniquePinNumbers(['A1', 'A1'])).toThrow(RangeError)
  expect(() => validateUniquePinNumbers([' A'])).toThrow(TypeError)
  expect(() => validateUniquePinNumbers(['A1', 'A1', ' '])).toThrow(TypeError)
  expect(() => validateUniquePinNumbers('A1' as unknown as string[])).toThrow(TypeError)
})

test('PNV AC01–03 printable ASCII only, including both endpoints and trailing checks', () => {
  const chars = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i))
  for (const value of [...chars, chars.join(''), 'A01', '001', 'GND_1', 'VCC+', 'A/1']) {
    expect(validatePinNumber(value)).toBeUndefined()
  }
  for (const invalid of [' ', '\t', '\r', '\n', '\0', '\x7f', '\xa0', '中', 'Ａ', 'Ω', 'é',
    '\u0301', '😀', '\ud800', '\udfff']) {
    for (const value of [invalid, invalid + '1', 'A' + invalid, 'A' + invalid + '1']) {
      expect(() => validatePinNumber(value)).toThrow(TypeError)
    }
    expect(() => validateUniquePinNumbers([invalid])).toThrow(TypeError)
  }
  expect(() => validatePinNumber(Object('A'))).toThrow(TypeError)
})
