import { isDecimalValue, type DecimalValue as D } from '@cp-web/shared'
import { point2D, type Point2D } from '@cp-web/domain-model'
import { midpoint } from './coordinates.ts'

export function boundingBox(minX: D, minY: D, maxX: D, maxY: D) {
  if (![minX, minY, maxX, maxY].every(isDecimalValue)) throw new TypeError('Expected decimals')
  if (minX.compare(maxX) > 0 || minY.compare(maxY) > 0) throw new RangeError('Inverted bounds')
  return Object.freeze({ minX, minY, maxX, maxY })
}

export type BoundingBox2D = ReturnType<typeof boundingBox>
function checkedBox({ minX, minY, maxX, maxY }: BoundingBox2D) {
  return boundingBox(minX, minY, maxX, maxY)
}

export function width(input: BoundingBox2D) {
  const b = checkedBox(input)
  return b.maxX.subtract(b.minX)
}

export function height(input: BoundingBox2D) {
  const b = checkedBox(input)
  return b.maxY.subtract(b.minY)
}

export function boundsCenter(input: BoundingBox2D) {
  const b = checkedBox(input)
  return midpoint(point2D(b.minX, b.minY), point2D(b.maxX, b.maxY))
}

const min = (a: D, b: D) => a.compare(b) < 0 ? a : b
const max = (a: D, b: D) => a.compare(b) > 0 ? a : b

export function union(a: BoundingBox2D, b: BoundingBox2D) {
  a = checkedBox(a)
  b = checkedBox(b)
  return boundingBox(min(a.minX, b.minX), min(a.minY, b.minY), max(a.maxX, b.maxX), max(a.maxY, b.maxY))
}

export function pointBounds(p: Point2D) {
  return boundingBox(p.x, p.y, p.x, p.y)
}
