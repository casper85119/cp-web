import { decimal, type DecimalValue } from '@cp-web/shared'
import type { Point2D } from '@cp-web/domain-model'

// Internal finite-decimal intermediates only. Keep powers separate even
// when the final exponent is close to either limit of DecimalValue.
type Term = { coefficient: bigint, power: bigint }
const digitBudget = 10000

function parts(value: DecimalValue): Term {
  const [mantissa, exponent = '0'] = value.toString().split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  const digits = whole + fraction
  if (digits.replace('-', '').length > digitBudget) throw new RangeError('Exact coefficient budget exceeded')
  return { coefficient: BigInt(digits), power: BigInt(exponent) - BigInt(fraction.length) }
}

export function mean(a: DecimalValue, b: DecimalValue) {
  if (a.equals(b)) return a
  const two = decimal('2')
  if (a.equals(decimal('0'))) return b.divide(two)
  if (b.equals(decimal('0'))) return a.divide(two)

  const x = parts(a)
  const y = parts(b)
  const [high, low] = x.power >= y.power ? [x, y] : [y, x]
  const gap = high.power - low.power
  // Beyond the last coefficient digit and 42 further places, the smaller
  // term can only break a P40 tie. Preserve its sign on the same side of
  // that tie without expanding the entire exponent gap.
  const limit = BigInt(String(low.coefficient).length) + 42n
  const shift = gap > limit ? limit : gap
  const total = high.coefficient * 10n ** shift + low.coefficient
  // Divide the exact integer sum once in shared's P40 context, then restore
  // its scale without a second arithmetic rounding or intermediate overflow.
  const rounded = parts(decimal(String(total)).divide(two))
  return decimal(rounded.coefficient + 'e' + (rounded.power + high.power - shift))
}

function squareDifference(a: DecimalValue, b: DecimalValue): Term[] {
  if (a.equals(b)) return []
  const x = parts(a)
  const y = parts(b)
  return [
    { coefficient: x.coefficient ** 2n, power: 2n * x.power },
    { coefficient: -2n * x.coefficient * y.coefficient, power: x.power + y.power },
    { coefficient: y.coefficient ** 2n, power: 2n * y.power },
  ]
}

// Compare (ax-bx)² + (ay-by)² - tolerance² to zero. At most seven terms.
// Descending powers allow exact cancellation before considering smaller terms.
export function withinSquaredDistance(a: Point2D, b: Point2D, tolerance: DecimalValue) {
  const t = parts(tolerance)
  const terms = [
    ...squareDifference(a.x, b.x), ...squareDifference(a.y, b.y),
    { coefficient: -(t.coefficient ** 2n), power: 2n * t.power },
  ].filter(term => term.coefficient !== 0n)
  return signedSum(terms) <= 0n
}

// Check the identity in the original decimal values, independently of P40 rounding.
export function requireSum(a: DecimalValue, b: DecimalValue, result: DecimalValue) {
  const terms = [a, b, result.negate()].map(parts).filter(term => term.coefficient !== 0n)
  if (terms.length && signedSum(terms) !== 0n) throw new RangeError('Inexact shape dimension or displacement')
}

// Only the sign is meaningful when the exponent gap permits early termination.
function signedSum(terms: Term[]) {
  terms.sort((x, y) => x.power === y.power ? 0 : x.power > y.power ? -1 : 1)
  let total = 0n
  let power = terms[0].power
  for (const term of terms) {
    const gap = power - term.power
    if (total !== 0n) {
      // Each coefficient is < 2 * 10^(2 * digitBudget). Across a larger
      // gap even all remaining terms together cannot change the sign.
      if (gap > BigInt(2 * digitBudget + 1)) return total
      total *= 10n ** gap
    }
    total += term.coefficient
    power = term.power
  }
  return total
}
