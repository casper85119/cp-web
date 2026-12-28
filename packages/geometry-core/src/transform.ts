import { modularSum, type DecimalValue as D } from '@cp-web/shared'
import {
  point2D, vector2D, arcComponent, lineComponent,
  type Point2D, type Vector2D, type LineComponent, type ArcComponent,
} from '@cp-web/domain-model'
import { normalizeAngle, sinCos, zero, quarter, half, threeQuarters, turn } from './angle.ts'
import { addVector, subtractPoints, checkPoint, checkVector } from './coordinates.ts'
import { arcBounds } from './arc.ts'
import { lineBounds } from './line.ts'

export function transform2D(position: Point2D, rotation: D) {
  checkPoint(position)
  return Object.freeze({ position: point2D(position.x, position.y), rotation: normalizeAngle(rotation) })
}

export type Transform2D = ReturnType<typeof transform2D>

function rotate(v: Vector2D, angle: D) {
  checkVector(v)
  const { x, y } = v
  if (angle.equals(zero)) return vector2D(x, y)
  if (angle.equals(quarter)) return vector2D(y.negate(), x)
  if (angle.equals(half)) return vector2D(x.negate(), y.negate())
  if (angle.equals(threeQuarters)) return vector2D(y, x.negate())
  const { sin, cos } = sinCos(angle)
  return vector2D(x.multiply(cos).subtract(y.multiply(sin)), x.multiply(sin).add(y.multiply(cos)))
}

export const vectorToWorld = (v: Vector2D, t: Transform2D) => rotate(v, t.rotation)
export const vectorToLocal = (v: Vector2D, t: Transform2D) => rotate(v, normalizeAngle(t.rotation.negate()))

export function localToWorld(p: Point2D, t: Transform2D) {
  checkPoint(p)
  return addVector(t.position, vectorToWorld(vector2D(p.x, p.y), t))
}

export function worldToLocal(p: Point2D, t: Transform2D) {
  const v = vectorToLocal(subtractPoints(p, t.position), t)
  return point2D(v.x, v.y)
}

export function transformLine(line: LineComponent, t: Transform2D) {
  return lineComponent(localToWorld(line.start, t), localToWorld(line.end, t))
}

export function transformArc(arc: ArcComponent, t: Transform2D) {
  return arcComponent(localToWorld(arc.center, t), arc.radius,
    modularSum(arc.startAngle, t.rotation, turn), arc.sweepAngle)
}

export function worldBounds(component: ArcComponent | LineComponent, t: Transform2D) {
  if (component.kind === 'arc') return arcBounds(transformArc(component, t))
  if (component.kind === 'line') return lineBounds(transformLine(component, t))
  throw new TypeError('Expected line or arc')
}
