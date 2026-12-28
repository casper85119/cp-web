import { expect, test } from 'vitest'
import Decimal from 'decimal.js'
import { decimal as d, parseDecimalInput, modularSum, pi } from '@cp-web/shared'

test('P40 ties to even, independent of external settings', () => {
  const { precision, rounding } = Decimal
  try {
    Decimal.set({ precision: 2, rounding: Decimal.ROUND_UP })
    const base = '1.' + '0'.repeat(38)
    expect(d(base + '25').add(d('0')).toString()).toBe(base + '2')
    expect(d(base + '35').multiply(d('1')).toString()).toBe(base + '4')
    expect(d('1').divide(d('3')).toString()).toBe('0.' + '3'.repeat(40))
    expect(Decimal.precision).toBe(2)
    expect(d('1').constructor).not.toHaveProperty('set')
  } finally {
    Decimal.set({ precision, rounding })
  }
})

test('immutable arithmetic and exact comparisons', () => {
  const a = d('-0.1')
  expect(Object.isFrozen(a)).toBe(true)
  expect(a.abs()).not.toBe(a)
  expect(a.negate().add(d('0.2')).equals(d('0.30'))).toBe(true)
  expect(a.subtract(d('0.2')).toString()).toBe('-0.3')
  expect(a.multiply(d('10')).toString()).toBe('-1')
  expect(d('2.25').sqrt().toString()).toBe('1.5')
  expect(a.compare(d('0'))).toBe(-1)
  expect(a.add(a.negate()).toString()).toBe('0')
  expect(a.toString()).toBe('-0.1')
})

test('invalid inputs and arithmetic range errors', () => {
  for (const input of [0, null, {}, [], '', ' ', 'NaN', 'Infinity', '-Infinity', '0x1',
    '1_2', '1.2.3', '1e9000000000000001', '1e-9000000000000001']) {
    expect(() => d(input as string)).toThrow()
  }
  expect(() => d('1').divide(d('0'))).toThrow()
  expect(() => d('-1').sqrt()).toThrow()
  expect(() => d('1e9000000000000000').multiply(d('10'))).toThrow()
  const tiny = d('1e-9000000000000000')
  expect(() => tiny.divide(d('10'))).toThrow()
  expect(() => d('1.1e-9000000000000000').subtract(tiny)).toThrow()
})

test('lossless JSON and lossy renderer boundary', () => {
  const text = '1.' + '0'.repeat(50) + '1'
  const a = d(text)
  expect(JSON.stringify(a)).toBe(JSON.stringify(text))
  expect(d(JSON.parse(JSON.stringify(a))).equals(a)).toBe(true)
  expect(a.equals(d('1'))).toBe(false)
  expect(a.toRendererNumber()).toBe(1)
  expect(d('-2.5').toRendererNumber()).toBe(-2.5)
  for (const input of ['1e400', '1e-400']) expect(() => d(input).toRendererNumber()).toThrow()
})

test('UI scale is independent of numeric precision', () => {
  for (const [places, text] of ['5', '5.0', '5.00', '5.000', '5.0000'].entries()) {
    const parsed = parseDecimalInput(text, places)
    expect(parsed.displayDecimalPlaces).toBe(places)
    expect(parsed.value.format(places)).toBe(text)
    expect(parsed.value.toString()).toBe('5')
  }
  expect(() => parseDecimalInput('5.0', 0)).toThrow()
  expect(() => parseDecimalInput('1e2', 4)).toThrow()
  expect(() => parseDecimalInput('1.23456', 4)).toThrow()
  expect(d('1.23456').toString()).toBe('1.23456')
})

test('both parsers require the entire string, only storage accepts exponents', () => {
  for (const text of ['5\n', '5\r\n', '5\t', '\t5', ' 5', '5 ', '5x', '', 5, null, ['5']]) {
    expect(() => d(text as string)).toThrow(TypeError)
    expect(() => parseDecimalInput(text as string, 4)).toThrow(TypeError)
  }
  expect(() => parseDecimalInput('1e+50', 4)).toThrow()
  expect(d('1e+50').toJSON()).toBe('1e+50')
})

test('fixed output budget includes sign, decimal point and fractional digits', () => {
  expect(() => d('-1e999994').format(4)).toThrow(/budget/)
  expect(() => d('1e999995').format(4)).toThrow(/budget/)
  expect(d('1e999994').format(4).length).toBe(1_000_000)
})

test('private P40 trig and exact remainder budgets', () => {
  expect(String(pi)).toBe('3.141592653589793238462643383279502884197')
  expect(Object.isFrozen(pi)).toBe(true)
  expect(pi.constructor).not.toHaveProperty('set')
  expect(String(d('1').atan2(d('0')))).toBe('1.570796326794896619231321691639751442099')
  expect(String(modularSum(d('1e9999'), d('-1'), d('360')))).toBe('279')
  expect(() => modularSum(d('1e10000'), d('0'), d('360'))).toThrow(RangeError)
  expect(() => d('1e101').sin()).toThrow(RangeError)
  expect(() => d('1.' + '2'.repeat(500)).cos()).toThrow(RangeError)
})
