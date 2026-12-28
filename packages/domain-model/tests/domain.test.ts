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
