import { decimal as d, isDecimalValue, pi, type DecimalValue as D } from '@cp-web/shared'
import { point2D, vector2D, equal2D, type Point2D as P, type Vector2D as V } from '@cp-web/domain-model'
import { half, normalizeAngle, quarter, threeQuarters, zero } from './angle.ts'

export function checkPoint(p: P) {
  if (p.kind !== 'point' || !isDecimalValue(p.x) || !isDecimalValue(p.y)) throw new TypeError('Expected point')
}

export function checkVector(v: V) {
  if (v.kind !== 'vector' || !isDecimalValue(v.x) || !isDecimalValue(v.y)) throw new TypeError('Expected vector')
}

function sum(a: D, b: D) {
  return b.equals(zero) ? a : a.equals(zero) ? b : a.add(b)
}

export function subtractPoints(a: P, b: P) {
  checkPoint(a)
  checkPoint(b)
  return vector2D(sum(a.x, b.x.negate()), sum(a.y, b.y.negate()))
}

export function addVector(p: P, v: V) {
  checkPoint(p)
  checkVector(v)
  return point2D(sum(p.x, v.x), sum(p.y, v.y))
}

export function subtractVector(p: P, v: V) {
  checkVector(v)
  return addVector(p, vector2D(v.x.negate(), v.y.negate()))
}

export function addVectors(a: V, b: V) {
  checkVector(a)
  checkVector(b)
  return vector2D(sum(a.x, b.x), sum(a.y, b.y))
}

export function subtractVectors(a: V, b: V) {
  checkVector(b)
  return addVectors(a, vector2D(b.x.negate(), b.y.negate()))
}

export function scaleVector(v: V, scalar: D) {
  checkVector(v)
  return vector2D(v.x.multiply(scalar), v.y.multiply(scalar))
}

export function divideVector(v: V, scalar: D) {
  checkVector(v)
  return vector2D(v.x.divide(scalar), v.y.divide(scalar))
}

export function dot(a: V, b: V) {
  checkVector(a)
  checkVector(b)
  return a.x.multiply(b.x).add(a.y.multiply(b.y))
}

export function cross(a: V, b: V) {
  checkVector(a)
  checkVector(b)
  return a.x.multiply(b.y).subtract(a.y.multiply(b.x))
}

function scale(v: V) {
  checkVector(v)
  const x = v.x.abs()
  const y = v.y.abs()
  return x.compare(y) >= 0 ? x : y
}

// One scaled component has magnitude one. Below 1e-21 the square cannot
// change 1 + ratio² at P40, even at the decimal exponent limit.
function scaledLength(v: V, max: D) {
  const min = v.x.abs().equals(max) ? v.y.abs() : v.x.abs()
  const one = d('1')
  if (min.equals(zero)) return one
  if (max.compare(one) >= 0 && min.compare(max.multiply(d('1e-21'))) < 0) return one
  const ratio = min.divide(max)
  return ratio.compare(d('1e-21')) < 0 ? one : one.add(ratio.multiply(ratio)).sqrt()
}

export function vectorLength(v: V) {
  const max = scale(v)
  return max.equals(zero) ? zero : max.multiply(scaledLength(v, max))
}

export function normalizeVector(v: V) {
  const max = scale(v)
  if (max.equals(zero)) throw new RangeError('Cannot normalize zero vector')
  return divideVector(divideVector(v, max), scaledLength(v, max))
}

export function directionAngle(v: V) {
  checkVector(v)
  if (v.x.equals(zero)) {
    if (v.y.equals(zero)) throw new RangeError('Undefined direction')
    return v.y.compare(zero) > 0 ? quarter : threeQuarters
  }
  if (v.y.equals(zero)) return v.x.compare(zero) > 0 ? zero : half
  return normalizeAngle(v.y.atan2(v.x).divide(pi).multiply(half))
}

export function distance(a: P, b: P) {
  return vectorLength(subtractPoints(a, b))
}

export function pointsEqual(a: P, b: P) {
  checkPoint(a)
  checkPoint(b)
  return equal2D(a, b)
}

export function withinDistance(a: P, b: P, tolerance: D) {
  if (!isDecimalValue(tolerance)) throw new TypeError('Expected decimal tolerance')
  if (tolerance.compare(zero) < 0) throw new RangeError('Negative tolerance')
  return tolerance.equals(zero) ? pointsEqual(a, b) : distance(a, b).compare(tolerance) <= 0
}

function mean(a: D, b: D) {
  if (a.equals(b)) return a
  const two = d('2')
  // Only same-sign operands can overflow the sum. If the smaller
  // magnitude is below one, it cannot affect rounding at this scale.
  const limit = d('5e9000000000000000')
  if (a.compare(zero) === b.compare(zero) &&
      (a.abs().compare(limit) >= 0 || b.abs().compare(limit) >= 0)) {
    if (a.abs().compare(d('1')) < 0) return b.divide(two)
    if (b.abs().compare(d('1')) < 0) return a.divide(two)
    return a.divide(two).add(b.divide(two))
  }
  return a.add(b).divide(two)
}

export function midpoint(a: P, b: P) {
  checkPoint(a)
  checkPoint(b)
  return point2D(mean(a.x, b.x), mean(a.y, b.y))
}
