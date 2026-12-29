import { equal2D, type PlacedShape, type Shape, type Transform2D, type Point2D } from '@cp-web/domain-model'
import type { ResizeAnchor } from '@cp-web/geometry-core'
import { snapshot } from './snapshot.ts'

export function pointSnapshot(position: Point2D) {
  return snapshot(position, ['kind', 'x', 'y'])
}

export function resizeSnapshot(kind: Shape['kind'], parameters: Shape['parameters'], anchor?: ResizeAnchor) {
  const dimensions = kind === 'circle' ? ['radius'] :
    kind === 'dShape' ? ['width', 'height', 'direction'] : ['width', 'height']
  const otherDimensions = ['width', 'height', 'direction', 'radius'].filter(key => !dimensions.includes(key))
  const sizes = snapshot(parameters, dimensions, [], otherDimensions)
  const axes = anchor === undefined ? undefined : snapshot(anchor, [], ['x', 'y'])
  return { sizes, axes }
}

function sameShape(a: Shape, b: Shape) {
  if (a.kind !== b.kind) return false
  if (a.kind === 'circle' || b.kind === 'circle') {
    return a.kind === 'circle' && b.kind === 'circle' && a.parameters.radius.equals(b.parameters.radius)
  }
  return a.parameters.width.equals(b.parameters.width) && a.parameters.height.equals(b.parameters.height) &&
    (a.kind !== 'dShape' || (b.kind === 'dShape' && a.parameters.direction === b.parameters.direction))
}

export function sameTransform(a: Transform2D, b: Transform2D) {
  return equal2D(a.position, b.position) && a.rotation.equals(b.rotation)
}

export function samePlacement(a: PlacedShape, b: PlacedShape) {
  return sameTransform(a.transform, b.transform) && sameShape(a.shape, b.shape)
}
