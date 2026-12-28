import { decimal as d, modularSum, pi, type DecimalValue as D } from '@cp-web/shared'

export const zero = d('0')
export const quarter = d('90')
export const half = d('180')
export const threeQuarters = d('270')
export const turn = d('360')
const one = d('1')
const axes = [zero, quarter, half, threeQuarters, turn]

export function normalizeAngle(angle: D) {
  return modularSum(angle, zero, turn)
}

export function radians(degrees: D) {
  return degrees.divide(half).multiply(pi)
}

// Reduce about the nearest axis before P40 conversion to retain tiny offsets.
export function sinCos(angle: D) {
  const direction = normalizeAngle(angle)
  const axis = axes.find(a => direction.compare(a.add(d('45'))) <= 0)!
  const delta = direction.subtract(axis)
  const r = radians(delta)
  const sin = delta.equals(zero) ? zero : r.sin()
  const cos = delta.equals(zero) ? one : r.cos()
  if (axis === quarter) return Object.freeze({ sin: cos, cos: sin.negate() })
  if (axis === half) return Object.freeze({ sin: sin.negate(), cos: cos.negate() })
  if (axis === threeQuarters) return Object.freeze({ sin: cos.negate(), cos: sin })
  return Object.freeze({ sin, cos })
}
