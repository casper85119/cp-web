import { decimal, modularSum, type DecimalValue as D } from '@cp-web/shared'
import {
  vector2D, type Vector2D, type Shape, type Point2D, type PlacedShape, type Transform2D,
} from '@cp-web/domain-model'
import { turn, zero, quarter, half, threeQuarters } from './angle.ts'
import { addVector, checkPoint, subtractPoints } from './coordinates.ts'
import { requireSum } from './exact.ts'
import {
  componentBounds, createCircle, createDShape, createOblong, createRectangle,
  localBounds, oblongOrientation,
} from './shape.ts'
import { checkedTransform, transform2D, transformArc, transformLine, vectorToWorld } from './transform.ts'

export type ResizeAnchor = Readonly<{
  x?: 'left' | 'center' | 'right'
  y?: 'bottom' | 'center' | 'top'
}>

const placements = new WeakSet<PlacedShape>()

export function assertPlacedShape(value: unknown): asserts value is PlacedShape {
  if (!placements.has(value as PlacedShape)) throw new TypeError('Expected a factory-created placement')
}

function checked(input: PlacedShape) {
  assertPlacedShape(input)
  return input
}

export function placeShape(shape: Shape, transform: Transform2D): PlacedShape {
  localBounds(shape)
  const placed = Object.freeze({ shape, transform: Object.freeze(checkedTransform(transform)) })
  placements.add(placed)
  return placed
}

export function withPosition(input: PlacedShape, position: Point2D) {
  const { shape, transform } = checked(input)
  return placeShape(shape, transform2D(position, transform.rotation))
}

export function withRotation(input: PlacedShape, rotation: D) {
  const { shape, transform } = checked(input)
  return placeShape(shape, transform2D(transform.position, rotation))
}

export function worldComponents(input: PlacedShape) {
  const { shape, transform } = checked(input)
  return Object.freeze(shape.components.map(({ key, geometry }) => Object.freeze({
    key, geometry: geometry.kind === 'line' ? transformLine(geometry, transform) : transformArc(geometry, transform),
  })))
}

export function shapeWorldBounds(input: PlacedShape) {
  return componentBounds(worldComponents(input))
}

function rebuild(shape: Shape, parameters: Shape['parameters']) {
  if (!parameters || typeof parameters !== 'object') throw new TypeError('Expected parameters')
  if (shape.kind === 'circle' && 'radius' in parameters) return createCircle(parameters)
  if ('width' in parameters && 'height' in parameters) {
    if (shape.kind === 'rectangle') return createRectangle(parameters)
    if (shape.kind === 'oblong') {
      const next = createOblong(parameters)
      if (oblongOrientation(next) !== oblongOrientation(shape)) throw new RangeError('Locked oblong orientation')
      return next
    }
    if (shape.kind === 'dShape' && 'direction' in parameters) {
      const next = createDShape(parameters)
      if (next.parameters.direction !== shape.parameters.direction) throw new RangeError('Locked DShape direction')
      return next
    }
  }
  throw new TypeError('Parameters do not match shape')
}

function offset(previous: D, next: D, anchor: string) {
  if (anchor === 'center' || previous.equals(next)) return zero
  const delta = next.subtract(previous)
  requireSum(previous, delta, next)
  return anchor === 'left' || anchor === 'bottom' ? delta : delta.negate()
}

const one = decimal('1')

// Compare the recovered translation with the already rotated P40 component.
// A first-order rounding model is insufficient if the relative error squared
// still changes unity at working precision. Normalize before squaring so the
// check is independent of length units and the exponent of the displacement.
function checkTranslation(position: D, shift: D, moved: D, axial: boolean, rotationScale: D) {
  if (shift.equals(zero) && moved.equals(position)) return
  if (axial) return requireSum(position, shift, moved)
  const actual = moved.subtract(position)
  // Two rotated terms can cancel (e.g. a diagonal at 45 degrees). Only
  // disregard a residual if both the intended and recovered components
  // are invisible at the input vector's working precision.
  if (shift.abs().compare(rotationScale) < 0 && actual.abs().compare(rotationScale) < 0 &&
      rotationScale.add(shift.abs()).equals(rotationScale) &&
      rotationScale.add(actual.abs()).equals(rotationScale)) return
  if (shift.equals(zero)) throw new RangeError('Unexpected displacement')
  const relativeError = actual.divide(shift).subtract(one)
  if (!one.add(relativeError.multiply(relativeError)).equals(one)) {
    throw new RangeError('Lost anchor displacement precision')
  }
}

// Also used to check the difference between independently composed centers.
function checkMove({ position, rotation }: Transform2D, local: Vector2D, shift: Vector2D, moved: Point2D) {
  const axial = [zero, quarter, half, threeQuarters].some(axis => rotation.equals(axis))
  // Cancellation requires two nonzero contributions and cannot exceed
  // the scale of the smaller input. Single-axis moves get no exemption.
  const rotationScale = local.x.abs().compare(local.y.abs()) < 0 ? local.x.abs() : local.y.abs()
  checkTranslation(position.x, shift.x, moved.x, axial, rotationScale)
  checkTranslation(position.y, shift.y, moved.y, axial, rotationScale)
}

function translate(frame: Transform2D, local: Vector2D) {
  if (local.x.equals(zero) && local.y.equals(zero)) return frame.position
  const shift = vectorToWorld(local, frame)
  const moved = addVector(frame.position, shift)
  checkMove(frame, local, shift, moved)
  return moved
}

export function composeTransforms(parent: Transform2D, local: Transform2D): Transform2D {
  const frame = checkedTransform(parent)
  const { position, rotation } = checkedTransform(local)
  return Object.freeze({
    position: translate(frame, vector2D(position.x, position.y)),
    rotation: modularSum(frame.rotation, rotation, turn),
  })
}

/** Validate an absolute local position edit against both projected centers. */
export function assertLocalPositionMove(parent: Transform2D, before: Transform2D, after: Transform2D) {
  const frame = checkedTransform(parent)
  const start = checkedTransform(before)
  const end = checkedTransform(after)
  const delta = subtractPoints(end.position, start.position)
  // Subtraction itself can lose digits before the rotation even starts.
  requireSum(start.position.x, delta.x, end.position.x)
  requireSum(start.position.y, delta.y, end.position.y)
  const from = composeTransforms(frame, start)
  const to = composeTransforms(frame, end)
  // Positions are in the parent's axes, unlike shape-local anchor offsets.
  checkMove({ position: from.position, rotation: frame.rotation }, delta,
    vectorToWorld(delta, frame), to.position)
}

function planResize(input: PlacedShape, parameters: Shape['parameters'], anchor: ResizeAnchor = {}) {
  const { shape } = checked(input)
  if (!anchor || typeof anchor !== 'object' || Array.isArray(anchor) ||
      Reflect.ownKeys(anchor).some(key => key !== 'x' && key !== 'y')) throw new TypeError('Invalid anchor')
  const { x = 'center', y = 'center' } = anchor
  if (!['left', 'center', 'right'].includes(x) || !['bottom', 'center', 'top'].includes(y)) {
    throw new TypeError('Invalid local anchor')
  }
  const next = rebuild(shape, parameters)
  const before = localBounds(shape)
  const after = localBounds(next)
  // With kind and direction locked, the half extents uniquely determine the shape.
  if (before.maxX.equals(after.maxX) && before.maxY.equals(after.maxY)) return { next: shape, local: vector2D(zero, zero) }
  const local = vector2D(offset(before.maxX, after.maxX, x), offset(before.maxY, after.maxY, y))
  return { next, local }
}

function applyLocal(input: PlacedShape, { next, local }: ReturnType<typeof planResize>) {
  if (next === input.shape) return input
  const { transform } = input
  return placeShape(next, { position: translate(transform, local), rotation: transform.rotation })
}

export function resizeShape(input: PlacedShape, parameters: Shape['parameters'], anchor: ResizeAnchor = {}) {
  return applyLocal(input, planResize(input, parameters, anchor))
}

/** Choose the frame that absorbs the anchor displacement. Both results are immutable. */
export function resizeShapeAtParentTransform(
  input: PlacedShape, parent: Transform2D, parameters: Shape['parameters'],
  anchor: ResizeAnchor = {}, compensation: 'parent' | 'local' = 'local',
) {
  const plan = planResize(input, parameters, anchor)
  const frame = Object.freeze(checkedTransform(parent))
  const before = composeTransforms(frame, input.transform)
  if (compensation === 'parent') {
    // Rotate the raw offset once, with the composed angle, about the parent origin.
    const position = translate({ position: frame.position, rotation: before.rotation }, plan.local)
    const moved = Object.freeze({ position, rotation: frame.rotation })
    const placement = plan.next === input.shape ? input : placeShape(plan.next, input.transform)
    composeTransforms(moved, placement.transform)
    return Object.freeze({ parent: moved, placement })
  }
  if (compensation !== 'local') throw new TypeError('Invalid compensation frame')
  const placement = applyLocal(input, plan)
  const after = composeTransforms(frame, placement.transform)
  checkMove(before, plan.local, vectorToWorld(plan.local, before), after.position)
  return Object.freeze({ parent: frame, placement })
}

function displacement(start: D, end: D) {
  const delta = end.subtract(start)
  requireSum(start, delta, end)
  if (delta.equals(zero)) throw new RangeError('Zero extent')
  return delta
}

function doubled(delta: D) {
  const extent = delta.abs()
  const size = extent.multiply(decimal('2'))
  requireSum(extent, extent, size)
  return size
}

export function dShapeFromPoints(center: Point2D, corner: Point2D) {
  const a = checkPoint(center)
  const b = checkPoint(corner)
  const dx = displacement(a.x, b.x)
  const dy = displacement(a.y, b.y)
  const direction = dx.abs().compare(dy.abs()) >= 0
    ? (dx.compare(zero) > 0 ? 'right' : 'left')
    : (dy.compare(zero) > 0 ? 'top' : 'bottom')
  const shape = createDShape({ width: doubled(dx), height: doubled(dy), direction })
  return placeShape(shape, transform2D(a, zero))
}
