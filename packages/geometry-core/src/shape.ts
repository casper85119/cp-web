import { decimal, type DecimalValue as D } from '@cp-web/shared'
import {
  arcComponent, lineComponent, point2D, shapeParameters,
  type Shape, type ShapeComponent, type DShapeDirection, type RectangleParameters,
  type CircleParameters, type DShapeParameters, type RectangleShape, type CircleShape,
  type OblongShape, type DShape,
} from '@cp-web/domain-model'
import { zero, quarter, half, threeQuarters, turn } from './angle.ts'
import { arcBounds, arcEndPoint, arcStartPoint } from './arc.ts'
import { boundsCenter, height, union, width, type BoundingBox2D } from './bounds.ts'
import { pointsEqual } from './coordinates.ts'
import { requireSum } from './exact.ts'
import { lineBounds } from './line.ts'

const origin = point2D(zero, zero)
const two = decimal('2')
const sides = ['bottom', 'right', 'top', 'left'] as const
// Only fully checked, deeply frozen shapes enter this registry. Copies must
// be rebuilt from parameters, never adopted from structural component data.
const verified = new WeakMap<Shape, BoundingBox2D>()

export function localBounds(shape: Shape) {
  const bounds = verified.get(shape)
  if (!bounds) throw new TypeError('Expected a shape created by a standard factory')
  return bounds
}

export function localComponents(shape: Shape) {
  localBounds(shape)
  return shape.components
}

export function componentBounds(components: readonly ShapeComponent[]) {
  return components.map(({ geometry: g }) => g.kind === 'arc' ? arcBounds(g) : lineBounds(g)).reduce(union)
}

function finish<S extends Shape>(shape: S, a: D, b: D, caps: readonly DShapeDirection[]): S {
  const { components } = shape
  const keys = shape.kind === 'circle' ? ['arc'] : sides
  if (components.length !== keys.length) throw new RangeError('Wrong component count')
  for (const [i, { key, geometry }] of components.entries()) {
    const curved = key === 'arc' || caps.includes(key)
    if (key !== keys[i] || curved !== (geometry.kind === 'arc')) throw new RangeError('Invalid side')
    const next = components[(i + 1) % components.length].geometry
    const end = geometry.kind === 'line' ? geometry.end : arcEndPoint(geometry)
    const start = next.kind === 'line' ? next.start : arcStartPoint(next)
    if (!pointsEqual(end, start)) throw new RangeError('Open local contour')
  }
  const box = componentBounds(components)
  if (!box.minX.equals(a.negate()) || !box.maxX.equals(a) ||
      !box.minY.equals(b.negate()) || !box.maxY.equals(b) || !pointsEqual(boundsCenter(box), origin)) {
    throw new RangeError('Inconsistent local extents')
  }
  if (shape.kind !== 'circle' &&
      (!width(box).equals(shape.parameters.width) || !height(box).equals(shape.parameters.height))) {
    throw new RangeError('Inconsistent local dimensions')
  }
  Object.freeze(shape)
  verified.set(shape, box)
  return shape
}

function halfSize(size: D) {
  const result = size.divide(two)
  requireSum(result, result, size)
  return result
}

function inset(extent: D, radius: D) {
  const center = extent.subtract(radius)
  requireSum(center, radius, extent)
  return center
}

// Replace selected sides by outward semicircles. Their centers determine
// the tangent endpoints of both adjacent lines, including negative insets.
function contour(a: D, b: D, caps: readonly DShapeDirection[]) {
  const left = caps.includes('left') ? inset(a, b).negate() : a.negate()
  const right = caps.includes('right') ? inset(a, b) : a
  const bottom = caps.includes('bottom') ? inset(b, a).negate() : b.negate()
  const top = caps.includes('top') ? inset(b, a) : b
  const corners = [point2D(left, bottom), point2D(right, bottom), point2D(right, top), point2D(left, top)]
  function cap(side: DShapeDirection) {
    switch (side) {
      case 'bottom': return arcComponent(point2D(zero, bottom), a, half, half)
      case 'right': return arcComponent(point2D(right, zero), b, threeQuarters, half)
      case 'top': return arcComponent(point2D(zero, top), a, zero, half)
      case 'left': return arcComponent(point2D(left, zero), b, quarter, half)
    }
  }
  return Object.freeze(sides.map((key, i) => Object.freeze({
    key, geometry: caps.includes(key) ? cap(key) : lineComponent(corners[i], corners[(i + 1) % sides.length]),
  })))
}

export function createRectangle(input: RectangleParameters): RectangleShape {
  const parameters = shapeParameters('rectangle', input)
  const a = halfSize(parameters.width)
  const b = halfSize(parameters.height)
  return finish({ kind: 'rectangle', parameters, components: contour(a, b, []) }, a, b, [])
}

export function createCircle(input: CircleParameters): CircleShape {
  const parameters = shapeParameters('circle', input)
  const { radius } = parameters
  requireSum(radius, radius, radius.multiply(two))
  const geometry = arcComponent(origin, radius, zero, turn)
  const components = Object.freeze([Object.freeze({ key: 'arc' as const, geometry })])
  return finish({ kind: 'circle', parameters, components }, radius, radius, [])
}

function orientation({ width, height }: RectangleParameters) {
  return width.compare(height) > 0 ? 'horizontal' : 'vertical'
}

export function oblongOrientation(shape: OblongShape) {
  localBounds(shape)
  if (shape.kind !== 'oblong') throw new TypeError('Expected oblong')
  return orientation(shape.parameters)
}

export function createOblong(input: RectangleParameters): OblongShape {
  const parameters = shapeParameters('oblong', input)
  const a = halfSize(parameters.width)
  const b = halfSize(parameters.height)
  const caps: DShapeDirection[] = orientation(parameters) === 'horizontal' ? ['right', 'left'] : ['bottom', 'top']
  return finish({ kind: 'oblong', parameters, components: contour(a, b, caps) }, a, b, caps)
}

export function createDShape(input: DShapeParameters): DShape {
  const parameters = shapeParameters('dShape', input)
  const { width, height, direction } = parameters
  const a = halfSize(width)
  const b = halfSize(height)
  const horizontal = direction === 'right' || direction === 'left'
  if ((horizontal ? width.compare(b) : height.compare(a)) <= 0) throw new RangeError('Degenerate DShape')
  const caps = [direction]
  return finish({ kind: 'dShape', parameters, components: contour(a, b, caps) }, a, b, caps)
}
