import { checkedLine, checkedArc } from './components.ts'
import { isDecimalValue, modularSum, type DecimalValue as D } from '@cp-web/shared'
import {
  point2D, vector2D, arcComponent, lineComponent,
  type Transform2D, type Point2D, type Vector2D, type LineComponent, type ArcComponent,
} from '@cp-web/domain-model'
import { normalizeAngle, sinCos, zero, quarter, half, threeQuarters, turn } from './angle.ts'
import { addVector, subtractPoints, checkPoint, checkVector } from './coordinates.ts'
import { arcBounds } from './arc.ts'
import { lineBounds } from './line.ts'

export function transform2D(position: Point2D, rotation: D) {
  return Object.freeze({ position: checkPoint(position), rotation: normalizeAngle(rotation) })
}

export type { Transform2D } from '@cp-web/domain-model'

export function checkedTransform({ position, rotation }: Transform2D) {
  if (!isDecimalValue(rotation)) throw new TypeError('Expected decimal rotation')
  if (rotation.compare(zero) < 0 || rotation.compare(turn) >= 0) throw new RangeError('Invalid rotation')
  return { position: checkPoint(position), rotation }
}

function rotate(v: Vector2D, angle: D) {
  const { x, y } = v
  if (angle.equals(zero)) return vector2D(x, y)
  if (angle.equals(quarter)) return vector2D(y.negate(), x)
  if (angle.equals(half)) return vector2D(x.negate(), y.negate())
  if (angle.equals(threeQuarters)) return vector2D(y, x.negate())
  const { sin, cos } = sinCos(angle)
  return vector2D(x.multiply(cos).subtract(y.multiply(sin)), x.multiply(sin).add(y.multiply(cos)))
}

export const vectorToWorld = (v: Vector2D, t: Transform2D) =>
  rotate(checkVector(v), checkedTransform(t).rotation)
export const vectorToLocal = (v: Vector2D, t: Transform2D) =>
  rotate(checkVector(v), normalizeAngle(checkedTransform(t).rotation.negate()))

// Internal callers pass validated snapshots.
function toWorld(p: Point2D, t: Transform2D) {
  return addVector(t.position, rotate(vector2D(p.x, p.y), t.rotation))
}

export function localToWorld(p: Point2D, t: Transform2D) {
  return toWorld(checkPoint(p), checkedTransform(t))
}

export function worldToLocal(p: Point2D, t: Transform2D) {
  const { position, rotation } = checkedTransform(t)
  const v = rotate(subtractPoints(p, position), normalizeAngle(rotation.negate()))
  return point2D(v.x, v.y)
}

export function transformLine(line: LineComponent, t: Transform2D) {
  const { start, end } = checkedLine(line)
  const transform = checkedTransform(t)
  return lineComponent(toWorld(start, transform), toWorld(end, transform))
}

export function transformArc(arc: ArcComponent, t: Transform2D) {
  const { center, radius, startAngle, sweepAngle } = checkedArc(arc)
  const transform = checkedTransform(t)
  return arcComponent(toWorld(center, transform), radius,
    modularSum(startAngle, transform.rotation, turn), sweepAngle)
}

export function worldBounds(component: ArcComponent | LineComponent, t: Transform2D) {
  if (component.kind === 'arc') return arcBounds(transformArc(component, t))
  if (component.kind === 'line') return lineBounds(transformLine(component, t))
  throw new TypeError('Expected line or arc')
}
