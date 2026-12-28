import { checkedLine } from './components.ts'
import type { LineComponent } from '@cp-web/domain-model'
import { subtractPoints, vectorLength, directionAngle, midpoint } from './coordinates.ts'
import { union, pointBounds } from './bounds.ts'

/** Raw end minus start displacement. Use normalizeVector for the unit direction. */
export function lineVector(input: LineComponent) {
  const line = checkedLine(input)
  return subtractPoints(line.end, line.start)
}
export const lineLength = (line: LineComponent) => vectorLength(lineVector(line))
export const lineAngle = (line: LineComponent) => directionAngle(lineVector(line))
export function lineMidpoint(input: LineComponent) {
  const line = checkedLine(input)
  return midpoint(line.start, line.end)
}
export function lineBounds(input: LineComponent) {
  const line = checkedLine(input)
  return union(pointBounds(line.start), pointBounds(line.end))
}
