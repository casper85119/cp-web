import { modularSum, type DecimalValue as D } from '@cp-web/shared'
import { arcComponent, vector2D, type ArcComponent as Arc, type Point2D } from '@cp-web/domain-model'
import { half, quarter, threeQuarters, turn, zero, normalizeAngle, sinCos, radians } from './angle.ts'
import { addVector } from './coordinates.ts'
import { boundingBox, union, pointBounds } from './bounds.ts'

export function createArc(center: Point2D, radius: D, start: D, sweep: D) {
  return arcComponent(center, radius, normalizeAngle(start), sweep)
}

export const arcDirection = (arc: Arc) => arc.sweepAngle.compare(zero) > 0 ? 'CCW' : 'CW'
export const isFullCircle = (arc: Arc) => arc.sweepAngle.abs().equals(turn)
export const arcLength = (arc: Arc) => arc.radius.multiply(radians(arc.sweepAngle.abs()))
export const arcEndAngle = (arc: Arc) => isFullCircle(arc)
  ? arc.startAngle : modularSum(arc.startAngle, arc.sweepAngle, turn)

export function arcContainsAngle(arc: Arc, angle: D) {
  const delta = arcDirection(arc) === 'CCW'
    ? modularSum(angle, arc.startAngle.negate(), turn)
    : modularSum(arc.startAngle, angle.negate(), turn)
  return delta.compare(arc.sweepAngle.abs()) <= 0
}

function at(arc: Arc, angle: D) {
  const { sin, cos } = sinCos(angle)
  return addVector(arc.center, vector2D(arc.radius.multiply(cos), arc.radius.multiply(sin)))
}

export const arcStartPoint = (arc: Arc) => at(arc, arc.startAngle)
export const arcEndPoint = (arc: Arc) => isFullCircle(arc) ? arcStartPoint(arc) : at(arc, arcEndAngle(arc))

export function arcBounds(arc: Arc) {
  const { center: { x, y }, radius: r } = arc
  if (isFullCircle(arc)) return boundingBox(x.subtract(r), y.subtract(r), x.add(r), y.add(r))
  let box = union(pointBounds(arcStartPoint(arc)), pointBounds(arcEndPoint(arc)))
  for (const axis of [zero, quarter, half, threeQuarters]) {
    if (arcContainsAngle(arc, axis)) box = union(box, pointBounds(at(arc, axis)))
  }
  return box
}
