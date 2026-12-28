import { decimal, isDecimalValue, validateDecimalPlaces, type DecimalValue } from '@cp-web/shared'

// Exact counts of 0.0001 mm per unit.
const factors = { mm: 10000n, inch: 254000n, mil: 254n, μm: 10n, cm: 100000n }
export type LengthUnit = keyof typeof factors

function factor(unit: LengthUnit) {
  if (typeof unit !== 'string' || !Object.hasOwn(factors, unit)) {
    throw new TypeError('Unsupported length unit')
  }
  return factors[unit]
}

export type EnvironmentSettings = Readonly<{
  primaryUnit: LengthUnit
  secondaryUnit: LengthUnit
  decimalPlaces: number
}>

export function createEnvironmentSettings(input: EnvironmentSettings = {
  primaryUnit: 'mm', secondaryUnit: 'inch', decimalPlaces: 4,
}): EnvironmentSettings {
  const { primaryUnit, secondaryUnit, decimalPlaces } = input
  if (factor(primaryUnit) === factor(secondaryUnit)) throw new RangeError('Units must differ')
  validateDecimalPlaces(decimalPlaces)
  return Object.freeze({ primaryUnit, secondaryUnit, decimalPlaces })
}

// Keep powers of ten separate so even extreme exponents need no zero padding.
function parts(value: DecimalValue) {
  if (!isDecimalValue(value)) throw new TypeError('Expected DecimalValue')
  const [mantissa, exponent = '0'] = value.toString().split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  return { coefficient: BigInt(whole + fraction), power: BigInt(exponent) - BigInt(fraction.length) }
}

export function convertLength(value: DecimalValue, from: LengthUnit, to: LengthUnit) {
  const { coefficient, power } = parts(value)
  const numerator = coefficient * factor(from)
  const denominator = factor(to)
  if (from === to) return value
  // Only the division rounds. Decimal shifts preserve significant digits.
  const quotient = decimal(String(numerator)).divide(decimal(String(denominator)))
  const result = parts(quotient)
  return decimal(result.coefficient + 'e' + (result.power + power))
}

export function formatSecondary(value: DecimalValue, from: LengthUnit, to: LengthUnit, places: number) {
  validateDecimalPlaces(places)
  const { coefficient, power } = parts(value)
  const shift = power + BigInt(places)
  let numerator = (coefficient < 0n ? -coefficient : coefficient) * factor(from)
  let denominator = factor(to)
  // A denominator with at least two extra digits is strictly beyond twice the numerator.
  if (-shift > BigInt(numerator.toString().length)) return decimal('0').format(places)
  if (shift > 1_000_000n) throw new RangeError('Fixed output too large')
  if (shift >= 0n) numerator *= 10n ** shift
  else denominator *= 10n ** -shift

  const rounded = numerator / denominator + (2n * (numerator % denominator) >= denominator ? 1n : 0n)
  const signed = coefficient < 0n && rounded !== 0n ? -rounded : rounded
  return decimal(signed + 'e-' + places).format(places)
}

function coordinates<K extends 'point' | 'vector'>(kind: K, x: DecimalValue, y: DecimalValue) {
  if (!isDecimalValue(x) || !isDecimalValue(y)) throw new TypeError('Expected decimal coordinates')
  return Object.freeze({ kind, x, y })
}

export function point2D(x: DecimalValue, y: DecimalValue) {
  return coordinates('point', x, y)
}
export function vector2D(x: DecimalValue, y: DecimalValue) {
  return coordinates('vector', x, y)
}
export type Point2D = ReturnType<typeof point2D>
export type Vector2D = ReturnType<typeof vector2D>

export function equal2D(a: Point2D | Vector2D, b: Point2D | Vector2D) {
  return a.kind === b.kind && a.x.equals(b.x) && a.y.equals(b.y)
}
