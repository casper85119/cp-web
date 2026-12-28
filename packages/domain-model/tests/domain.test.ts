import { expect, expectTypeOf, test } from 'vitest'
import { decimal as d } from '@cp-web/shared'
import {
  convertLength, formatSecondary, createEnvironmentSettings, point2D, vector2D, equal2D,
  type EnvironmentSettings, type Point2D, type Vector2D,
} from '@cp-web/domain-model'

// Five independent representations of one inch.
const inch = { mm: '25.4', inch: '1', mil: '1000', μm: '25400', cm: '2.54' }
const units = Object.keys(inch) as (keyof typeof inch)[]
for (const from of units) {
  for (const to of units) {
    test(from + ' to ' + to, () => {
      const value = d(inch[from])
      expect(convertLength(value, from, to).toString()).toBe(inch[to])
      expect(formatSecondary(value, from, to, 4)).toBe(inch[to].includes('.')
        ? inch[to].padEnd(inch[to].indexOf('.') + 5, '0') : inch[to] + '.0000')
    })
  }
}

test('same unit preserves input and recurring quotient uses P40', () => {
  const a = d('1.' + '7'.repeat(50))
  expect(convertLength(a, 'mm', 'mm')).toBe(a)
  expect(convertLength(d('1'), 'mm', 'inch').toString()).toBe('0.03937007874015748031496062992125984251969')
})

test('secondary display examples', () => {
  expect(formatSecondary(d('5'), 'mm', 'inch', 4)).toBe('0.1969')
  expect(formatSecondary(d('12.7'), 'mm', 'inch', 4)).toBe('0.5000')
  expect(formatSecondary(d('1'), 'inch', 'mil', 2)).toBe('1000.00')
  expect(formatSecondary(d('1'), 'cm', 'μm', 0)).toBe('10000')
  expect(formatSecondary(d('1'), 'mm', 'μm', 4)).toBe('1000.0000')
})

test('signed ties and neighbours beyond P40', () => {
  for (const sign of ['', '-']) {
    for (const text of ['0.0127', '0.0127' + '0'.repeat(50) + '1']) {
      const a = d(sign + text)
      expect(formatSecondary(a, 'mm', 'inch', 3)).toBe(sign + '0.001')
      expect(a.toString()).toBe(sign + text)
    }
    expect(formatSecondary(d(sign + '0.0126' + '9'.repeat(50)), 'mm', 'inch', 3)).toBe('0.000')
  }
})

test('settings validate runtime data', () => {
  const defaults = createEnvironmentSettings()
  expect(defaults).toEqual({ primaryUnit: 'mm', secondaryUnit: 'inch', decimalPlaces: 4 })
  expect(Object.isFrozen(defaults)).toBe(true)
  for (const patch of [{ primaryUnit: 'inch' }, { primaryUnit: 'toString' }, { secondaryUnit: 'ft' },
    ...[-1, 5, NaN, 2.5, '2'].map(decimalPlaces => ({ decimalPlaces }))]) {
    expect(() => createEnvironmentSettings({ ...defaults, ...patch } as EnvironmentSettings)).toThrow()
  }
})

test('distinct immutable world coordinates', () => {
  expectTypeOf<Point2D>().not.toExtend<Vector2D>()
  expectTypeOf<Vector2D>().not.toExtend<Point2D>()
  for (const make of [point2D, vector2D]) {
    const a = make(d('-2'), d('0'))
    expect(Object.isFrozen(a)).toBe(true)
    expect(equal2D(a, make(d('-2.0'), d('0')))).toBe(true)
    expect(equal2D(a, make(d('2'), d('0')))).toBe(false)
    // @ts-expect-error Reject untyped external coordinates at runtime too.
    expect(() => make(Infinity, d('0'))).toThrow()
  }
})

test('signed decade shifts at both Decimal exponent limits', () => {
  for (const sign of ['', '-']) {
    const large = d(sign + '1e9000000000000000')
    const small = d(sign + '1e-9000000000000000')
    expect(() => convertLength(large, 'cm', 'mm')).toThrow(RangeError)
    expect(() => convertLength(small, 'mm', 'cm')).toThrow(RangeError)
    expect(convertLength(large, 'mm', 'cm').toString()).toBe(sign + '1e+8999999999999999')
    expect(convertLength(small, 'cm', 'mm').toString()).toBe(sign + '1e-8999999999999999')
    expect(convertLength(d(sign + '0'), 'cm', 'mm').toString()).toBe('0')
  }
})

test('P40 carry across a decade can overflow or rescue a sub-minimum exponent', () => {
  // 41 nines round up to 10, whereas 40 nines are exactly representable.
  const nines = '9.' + '9'.repeat(39)
  const upper = 'e8999999999999999'
  expect(convertLength(d(nines + upper), 'cm', 'mm').toString()).toBe(nines + 'e+9000000000000000')
  const precise = d(nines + '9' + upper)
  expect(convertLength(precise, 'cm', 'cm')).toBe(precise)
  expect(() => convertLength(precise, 'cm', 'mm')).toThrow(RangeError)
  expect(convertLength(d(nines + '9e-9000000000000000'), 'mm', 'cm').toString())
    .toBe('1e-9000000000000000')
  expect(convertLength(d(nines + '9'), 'cm', 'mm').toString()).toBe('100')
})

test('secondary preflight bounds output and coefficient before expanding powers', () => {
  expect(() => formatSecondary(d('1e999999'), 'inch', 'μm', 0)).toThrow(/budget/)
  expect(() => formatSecondary(d('-1e999994'), 'inch', 'μm', 4)).toThrow(/budget/)
  expect(() => formatSecondary(d('1e9000000000000000'), 'mm', 'cm', 0)).toThrow(/budget/)
  const long = '1.' + '2'.repeat(1_000_000)
  expect(() => formatSecondary(d(long), 'cm', 'mm', 0)).toThrow(/budget/)
  expect(formatSecondary(d(long + 'e-100'), 'inch', 'μm', 4)).toBe('0.0000')
  expect(formatSecondary(d('-1e-9000000000000000'), 'inch', 'μm', 4)).toBe('0.0000')
  expect(formatSecondary(d('2e-9'), 'inch', 'μm', 4)).toBe('0.0001')
})
