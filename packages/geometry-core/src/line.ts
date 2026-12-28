import type { LineComponent } from '@cp-web/domain-model'
import { subtractPoints, vectorLength, directionAngle, midpoint } from './coordinates.ts'
import { union, pointBounds } from './bounds.ts'

/** Raw end minus start displacement. Use normalizeVector for the unit direction. */
export const lineVector = (line: LineComponent) => subtractPoints(line.end, line.start)
export const lineLength = (line: LineComponent) => vectorLength(lineVector(line))
export const lineAngle = (line: LineComponent) => directionAngle(lineVector(line))
export const lineMidpoint = (line: LineComponent) => midpoint(line.start, line.end)
export const lineBounds = (line: LineComponent) => union(pointBounds(line.start), pointBounds(line.end))
