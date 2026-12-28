import Decimal from 'decimal.js'

const Core = Decimal.clone({ defaults: true, precision: 40, rounding: Decimal.ROUND_HALF_EVEN })

export function validateDecimalPlaces(places: number) {
  if (!Number.isInteger(places) || places < 0 || places > 4) {
    throw new RangeError('Expected 0 to 4 decimal places')
  }
}

// Only the string constructor is reachable, even through value.constructor.
class Value {
  readonly #n: Decimal

  constructor(text: string) {
    if (typeof text !== 'string' || !/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text)) {
      throw new TypeError('Expected a decimal string')
    }
    this.#n = new Core(text)
    if (!this.#n.isFinite() || (this.#n.isZero() && /[1-9]/.test(text.split(/e/i)[0]))) {
      throw new RangeError('Decimal outside representable range')
    }
    Object.freeze(this)
  }

  static is(value: unknown): value is Value {
    return typeof value === 'object' && value !== null && #n in value
  }

  #result(n: Decimal, zeroAllowed: boolean) {
    if (!n.isFinite() || (n.isZero() && !zeroAllowed)) {
      throw new RangeError('Invalid operation or decimal range exceeded')
    }
    return new Value(n.toString())
  }

  add(b: Value) {
    return this.#result(this.#n.plus(b.#n), this.#n.eq(b.#n.neg()))
  }
  subtract(b: Value) {
    return this.#result(this.#n.minus(b.#n), this.equals(b))
  }
  multiply(b: Value) {
    return this.#result(this.#n.times(b.#n), this.#n.isZero() || b.#n.isZero())
  }
  divide(b: Value) {
    return this.#result(this.#n.div(b.#n), this.#n.isZero())
  }
  sqrt() { return this.#result(this.#n.sqrt(), this.#n.isZero()) }
  abs() { return this.#result(this.#n.abs(), this.#n.isZero()) }
  negate() { return this.#result(this.#n.neg(), this.#n.isZero()) }
  equals(b: Value) { return this.#n.eq(b.#n) }
  compare(b: Value) { return this.#n.cmp(b.#n) }
  toString() { return this.#n.toString() }
  toJSON() { return this.toString() }

  format(places: number) {
    validateDecimalPlaces(places)
    // Reserve one extra integer digit for a possible rounding carry.
    const width = Math.max(1, this.#n.e + 1) + Number(this.#n.isNegative())
      + (places ? places + 1 : 0) + Number(this.#n.dp() > places)
    if (width > 1_000_000 || this.#n.sd() > 1_000_000) {
      throw new RangeError('Fixed formatting budget exceeded')
    }
    return this.#n.toFixed(places)
  }

  toRendererNumber() {
    const n = this.#n.toNumber()
    if (!Number.isFinite(n) || (n === 0 && !this.#n.isZero())) {
      throw new RangeError('Outside renderer range')
    }
    return n
  }
}

Object.freeze(Value.prototype)
Object.freeze(Value)
export type DecimalValue = Value
export const isDecimalValue = Value.is
export function decimal(text: string): DecimalValue {
  return new Value(text)
}

export function parseDecimalInput(text: string, maxPlaces: number) {
  validateDecimalPlaces(maxPlaces)
  if (typeof text !== 'string' || !/^[+-]?\d+(?:\.\d+)?$/.test(text)) {
    throw new TypeError('Expected basic decimal input')
  }
  const displayDecimalPlaces = text.split('.')[1]?.length ?? 0
  if (displayDecimalPlaces > maxPlaces) throw new RangeError('Too many decimal places')
  return Object.freeze({ value: decimal(text), displayDecimalPlaces })
}
