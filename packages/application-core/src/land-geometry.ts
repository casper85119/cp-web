import type { DecimalValue } from '@cp-web/shared'
import type {
  Land, PadstackLayer, PadstackLayerId, PlacedShape, Point2D, Shape, Transform2D,
} from '@cp-web/domain-model'
import {
  assertLocalPositionMove, composeTransforms, placeShape, resizeShapeAtParentTransform, shapeWorldBounds, transform2D,
  union, withPosition, withRotation, worldComponents, type ResizeAnchor,
} from '@cp-web/geometry-core'
import { pointSnapshot, resizeSnapshot, samePlacement, sameTransform } from './geometry-input.ts'
import { checkUnlocked, edit, target } from './land.ts'
import { assertLand, register } from './provenance.ts'

function resolve(land: Land, id: PadstackLayerId) {
  assertLand(land)
  return target(land, id)
}

function world(land: Land, { placedShape }: PadstackLayer) {
  return placeShape(placedShape.shape, composeTransforms(land.transform, placedShape.transform))
}

export function getPadstackLayerWorldTransform(land: Land, id: PadstackLayerId): Transform2D {
  const layer = resolve(land, id)
  return composeTransforms(land.transform, layer.placedShape.transform)
}

export function getPadstackLayerWorldComponents(land: Land, id: PadstackLayerId) {
  return worldComponents(world(land, resolve(land, id)))
}

export function getPadstackLayerWorldBounds(land: Land, id: PadstackLayerId) {
  return shapeWorldBounds(world(land, resolve(land, id)))
}

export function getLandWorldBounds(land: Land) {
  assertLand(land)
  return land.layers.map(layer => shapeWorldBounds(world(land, layer))).reduce(union)
}

// Parent changes affect every child, even if a rounded projection looks unchanged.
function checkChildren(land: Land, parent: Transform2D, except?: PadstackLayer) {
  for (const layer of land.layers) {
    if (layer !== except) composeTransforms(parent, layer.placedShape.transform)
  }
}

function protectChildren(land: Land) {
  if (land.layers.some(layer => layer.locked)) throw new RangeError('Cannot move a locked layer')
}

function move(land: Land, transform: Transform2D): Land {
  const changed = !sameTransform(land.transform, transform)
  if (changed) checkChildren(land, transform)
  checkUnlocked(land)
  if (!changed) return land
  protectChildren(land)
  return register({ ...land, transform })
}

export function setLandPosition(land: Land, position: Point2D): Land {
  assertLand(land)
  return move(land, transform2D(pointSnapshot(position), land.transform.rotation))
}

export function setLandRotation(land: Land, rotation: DecimalValue): Land {
  assertLand(land)
  return move(land, transform2D(land.transform.position, rotation))
}

// The caller has validated the target's world transform, including any anchor shift.
function changeLayer(land: Land, layer: PadstackLayer, placedShape: PlacedShape, parent = land.transform) {
  const moved = !sameTransform(land.transform, parent)
  if (moved) checkChildren(land, parent, layer)
  checkUnlocked(land)
  if (layer.locked) throw new RangeError('Layer is locked')
  if (!moved && samePlacement(layer.placedShape, placedShape)) return land
  if (moved) protectChildren(land)
  return edit(land, layer, { ...layer, placedShape }, moved ? parent : land.transform)
}

export function setPadstackLayerLocalPosition(land: Land, id: PadstackLayerId, position: Point2D): Land {
  const layer = resolve(land, id)
  const next = withPosition(layer.placedShape, pointSnapshot(position))
  if (layer.id === land.primaryLayerId) throw new RangeError('Cannot position the primary layer')
  assertLocalPositionMove(land.transform, layer.placedShape.transform, next.transform)
  return changeLayer(land, layer, next)
}

export function setPadstackLayerLocalRotation(land: Land, id: PadstackLayerId, rotation: DecimalValue): Land {
  const layer = resolve(land, id)
  const next = withRotation(layer.placedShape, rotation)
  composeTransforms(land.transform, next.transform)
  return changeLayer(land, layer, next)
}

export function resizePadstackLayer(
  land: Land, id: PadstackLayerId, parameters: Shape['parameters'], anchor?: ResizeAnchor,
): Land {
  const layer = resolve(land, id)
  const { sizes, axes } = resizeSnapshot(layer.placedShape.shape.kind, parameters, anchor)
  const { parent, placement } = resizeShapeAtParentTransform(
    layer.placedShape, land.transform, sizes, axes, layer.id === land.primaryLayerId ? 'parent' : 'local',
  )
  return changeLayer(land, layer, placement, parent)
}
