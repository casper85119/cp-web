import type { ObjectCommonFields } from './object/common-fields.ts'
import type { Shape, PlacedShape } from './shape.ts'
import { nextName } from './object/names.ts'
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
  return { coefficient: whole + fraction, power: BigInt(exponent) - BigInt(fraction.length) }
}

export function convertLength(value: DecimalValue, from: LengthUnit, to: LengthUnit) {
  const { coefficient, power } = parts(value)
  const numerator = BigInt(coefficient) * factor(from)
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
  const multiplier = factor(from)
  let denominator = factor(to)
  const negative = coefficient.startsWith('-')
  const digits = coefficient.length - Number(negative)
  // For k = digits + shift + digits(multiplier) - digits(denominator),
  // the scaled magnitude lies below 10^(k+1). k <= -2 is safely below half.
  const k = BigInt(digits + String(multiplier).length - String(denominator).length) + shift
  if (k <= -2n) return decimal('0').format(places)

  // Reserve a carry, decimal point and sign before parsing the coefficient
  // or expanding either power. Bound intermediate work even for small outputs.
  const outputBound = k + 2n + BigInt(Number(negative) + Number(places > 0))
  if (outputBound > 1_000_000n || digits > 1_000_000 ||
      shift > 1_000_000n || shift < -1_000_000n) {
    throw new RangeError('Secondary formatting budget exceeded')
  }
  let numerator = BigInt(negative ? coefficient.slice(1) : coefficient) * multiplier
  if (shift >= 0n) numerator *= 10n ** shift
  else denominator *= 10n ** -shift

  const rounded = numerator / denominator + (2n * (numerator % denominator) >= denominator ? 1n : 0n)
  const signed = negative && rounded !== 0n ? -rounded : rounded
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

function snapshot(point: Point2D) {
  if (point.kind !== 'point') throw new TypeError('Expected Point2D')
  return point2D(point.x, point.y)
}

export function lineComponent(start: Point2D, end: Point2D) {
  const a = snapshot(start)
  const b = snapshot(end)
  if (equal2D(a, b)) throw new RangeError('Coincident line endpoints')
  return Object.freeze({ kind: 'line' as const, start: a, end: b })
}

// Storage accepts only canonical directions. Geometry Core normalizes raw angles.
export function arcComponent(center: Point2D, radius: DecimalValue,
  startAngle: DecimalValue, sweepAngle: DecimalValue) {
  const origin = snapshot(center)
  if (![radius, startAngle, sweepAngle].every(isDecimalValue)) throw new TypeError('Expected decimals')
  const zero = decimal('0')
  const turn = decimal('360')
  if (radius.compare(zero) <= 0) throw new RangeError('Non-positive radius')
  if (startAngle.compare(zero) < 0 || startAngle.compare(turn) >= 0) throw new RangeError('Invalid direction')
  if (sweepAngle.equals(zero) || sweepAngle.abs().compare(turn) > 0) throw new RangeError('Invalid sweep')
  return Object.freeze({ kind: 'arc' as const, center: origin, radius, startAngle, sweepAngle })
}

export type LineComponent = ReturnType<typeof lineComponent>
export type ArcComponent = ReturnType<typeof arcComponent>

export * from './shape.ts'
export * from './object/object-id.ts'
export { validateObjectName, validatePinNumber } from './object/names.ts'
export * from './object/common-fields.ts'
export * from './object/collection-validation.ts'

const prefixes = {
  rectangle: 'Rectangle', circle: 'Circle', oblong: 'Oblong', dShape: 'DShape',
} satisfies Record<Shape['kind'], string>

/** The caller supplies all names for one object kind, including duplicates. */
export function generateDefaultObjectName(shapeType: Shape['kind'], existingNames: readonly string[]): string {
  if (typeof shapeType !== 'string' || !Object.hasOwn(prefixes, shapeType)) throw new TypeError('Invalid shape kind')
  return nextName(prefixes[shapeType] + '_', existingNames)
}

interface StandardFields {
  readonly common: ObjectCommonFields
  readonly placedShape: PlacedShape
}

export interface Outline extends StandardFields { readonly kind: 'outline' }
export interface Board extends StandardFields { readonly kind: 'board' }
export interface Lead extends StandardFields {
  readonly kind: 'lead'
  readonly pinNumber: string
}

export interface StandardObjectByKind {
  readonly outline: Outline
  readonly lead: Lead
  readonly board: Board
}
export type StandardObjectKind = keyof StandardObjectByKind
export type StandardObject = StandardObjectByKind[StandardObjectKind]
export type { LayerType, PadstackLayer, Land, ObjectByKind, FootprintObject } from './land.ts'
