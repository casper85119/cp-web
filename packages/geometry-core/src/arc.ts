import { checkedArc } from './components.ts'
import { isDecimalValue, modularSum, type DecimalValue as D } from '@cp-web/shared'
import { arcComponent, vector2D, type ArcComponent as Arc, type Point2D } from '@cp-web/domain-model'
import { half, quarter, threeQuarters, turn, zero, normalizeAngle, sinCos, radians } from './angle.ts'
import { addVector } from './coordinates.ts'
import { boundingBox, union, pointBounds } from './bounds.ts'

export function createArc(center: Point2D, radius: D, start: D, sweep: D) {
  return arcComponent(center, radius, normalizeAngle(start), sweep)
}

const direction = (arc: Arc) => arc.sweepAngle.compare(zero) > 0 ? 'CCW' : 'CW'
const full = (arc: Arc) => arc.sweepAngle.abs().equals(turn)
const endAngle = (arc: Arc) => full(arc)
  ? arc.startAngle : modularSum(arc.startAngle, arc.sweepAngle, turn)

function contains(arc: Arc, angle: D) {
  const delta = direction(arc) === 'CCW'
    ? modularSum(angle, arc.startAngle.negate(), turn)
    : modularSum(arc.startAngle, angle.negate(), turn)
  return delta.compare(arc.sweepAngle.abs()) <= 0
}

function at(arc: Arc, angle: D) {
  const { sin, cos } = sinCos(angle)
  return addVector(arc.center, vector2D(arc.radius.multiply(cos), arc.radius.multiply(sin)))
}

export const arcDirection = (arc: Arc) => direction(checkedArc(arc))
export const isFullCircle = (arc: Arc) => full(checkedArc(arc))
export const arcEndAngle = (arc: Arc) => endAngle(checkedArc(arc))

export function arcLength(input: Arc) {
  const arc = checkedArc(input)
  return arc.radius.multiply(radians(arc.sweepAngle.abs()))
}

export function arcContainsAngle(input: Arc, angle: D) {
  if (!isDecimalValue(angle)) throw new TypeError('Expected decimal angle')
  return contains(checkedArc(input), angle)
}

export function arcStartPoint(input: Arc) {
  const arc = checkedArc(input)
  return at(arc, arc.startAngle)
}

export function arcEndPoint(input: Arc) {
  const arc = checkedArc(input)
  return at(arc, endAngle(arc))
}

export function arcBounds(input: Arc) {
  const arc = checkedArc(input)
  const { center: { x, y }, radius: r } = arc
  if (full(arc)) return boundingBox(x.subtract(r), y.subtract(r), x.add(r), y.add(r))
  let box = union(pointBounds(at(arc, arc.startAngle)), pointBounds(at(arc, endAngle(arc))))
  for (const axis of [zero, quarter, half, threeQuarters]) {
    if (contains(arc, axis)) box = union(box, pointBounds(at(arc, axis)))
  }
  return box
}
