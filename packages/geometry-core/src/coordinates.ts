import { mean, withinSquaredDistance } from './exact.ts'
import { decimal as d, isDecimalValue, pi, type DecimalValue as D } from '@cp-web/shared'
import { point2D, vector2D, equal2D, type Point2D as P, type Vector2D as V } from '@cp-web/domain-model'
import { half, normalizeAngle, quarter, threeQuarters, zero } from './angle.ts'

export function checkPoint(p: P) {
  if (p.kind !== 'point') throw new TypeError('Expected point')
  return point2D(p.x, p.y)
}

export function checkVector(v: V) {
  if (v.kind !== 'vector') throw new TypeError('Expected vector')
  return vector2D(v.x, v.y)
}

function sum(a: D, b: D) {
  return b.equals(zero) ? a : a.equals(zero) ? b : a.add(b)
}

export function subtractPoints(a: P, b: P) {
  a = checkPoint(a)
  b = checkPoint(b)
  return vector2D(sum(a.x, b.x.negate()), sum(a.y, b.y.negate()))
}

export function addVector(p: P, v: V) {
  p = checkPoint(p)
  v = checkVector(v)
  return point2D(sum(p.x, v.x), sum(p.y, v.y))
}

export function subtractVector(p: P, v: V) {
  v = checkVector(v)
  return addVector(p, vector2D(v.x.negate(), v.y.negate()))
}

export function addVectors(a: V, b: V) {
  a = checkVector(a)
  b = checkVector(b)
  return vector2D(sum(a.x, b.x), sum(a.y, b.y))
}

export function subtractVectors(a: V, b: V) {
  b = checkVector(b)
  return addVectors(a, vector2D(b.x.negate(), b.y.negate()))
}

export function scaleVector(v: V, scalar: D) {
  v = checkVector(v)
  return vector2D(v.x.multiply(scalar), v.y.multiply(scalar))
}

export function divideVector(v: V, scalar: D) {
  v = checkVector(v)
  return vector2D(v.x.divide(scalar), v.y.divide(scalar))
}

export function dot(a: V, b: V) {
  a = checkVector(a)
  b = checkVector(b)
  return a.x.multiply(b.x).add(a.y.multiply(b.y))
}

export function cross(a: V, b: V) {
  a = checkVector(a)
  b = checkVector(b)
  return a.x.multiply(b.y).subtract(a.y.multiply(b.x))
}

function scale(v: V) {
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
  v = checkVector(v)
  const max = scale(v)
  return max.equals(zero) ? zero : max.multiply(scaledLength(v, max))
}

export function normalizeVector(v: V) {
  v = checkVector(v)
  const max = scale(v)
  if (max.equals(zero)) throw new RangeError('Cannot normalize zero vector')
  return divideVector(divideVector(v, max), scaledLength(v, max))
}

export function directionAngle(v: V) {
  v = checkVector(v)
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
  a = checkPoint(a)
  b = checkPoint(b)
  return equal2D(a, b)
}

export function withinDistance(a: P, b: P, tolerance: D) {
  if (!isDecimalValue(tolerance)) throw new TypeError('Expected decimal tolerance')
  if (tolerance.compare(zero) < 0) throw new RangeError('Negative tolerance')
  if (tolerance.equals(zero)) return pointsEqual(a, b)
  return withinSquaredDistance(checkPoint(a), checkPoint(b), tolerance)
}

export function midpoint(a: P, b: P) {
  a = checkPoint(a)
  b = checkPoint(b)
  return point2D(mean(a.x, b.x), mean(a.y, b.y))
}
