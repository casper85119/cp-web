import {
  createComponentReference, type ComponentReference, type FootprintObject,
  type PlacedShape, type ShapeComponent,
} from '@cp-web/domain-model'
import { assertPlacedShape, localComponents, worldComponents } from '@cp-web/geometry-core'
import { assertFootprintObject } from './provenance.ts'
import { assertPadstackLayer } from './land.ts'
import { getPadstackLayerWorldComponents } from './land-geometry.ts'

export type ComponentReferenceFailureReason =
  | 'object-id-mismatch'
  | 'object-kind-mismatch'
  | 'layer-not-found'
  | 'component-not-found'

export type ComponentReferenceResolution =
  | Readonly<{ status: 'resolved', component: ShapeComponent }>
  | Readonly<{ status: 'invalid', reason: ComponentReferenceFailureReason }>

function invalid(reason: ComponentReferenceFailureReason): ComponentReferenceResolution {
  return Object.freeze({ status: 'invalid', reason })
}

function resolve(
  object: FootprintObject, reference: ComponentReference, space: 'local' | 'world',
): ComponentReferenceResolution {
  assertFootprintObject(object)
  const ref = createComponentReference(reference)
  if (object.common.id !== ref.objectId) return invalid('object-id-mismatch')

  let placement: PlacedShape
  if (object.kind === 'land') {
    if (ref.kind !== 'land') return invalid('object-kind-mismatch')
    const layer = object.layers.find(item => item.id === ref.layerId)
    if (!layer) return invalid('layer-not-found')
    assertPadstackLayer(layer)
    placement = layer.placedShape
  } else {
    if (ref.kind !== 'standard') return invalid('object-kind-mismatch')
    placement = object.placedShape
  }

  assertPlacedShape(placement)
  const matches = (item: ShapeComponent) => item.key === ref.componentKey
  const local = localComponents(placement.shape).find(matches)
  if (!local) return invalid('component-not-found')
  if (space === 'local') return Object.freeze({ status: 'resolved', component: local })

  // Only project a confirmed identity. Full-contour errors propagate unchanged.
  const contour = object.kind === 'land' && ref.kind === 'land'
    ? getPadstackLayerWorldComponents(object, ref.layerId)
    : worldComponents(placement)
  const component = contour.find(matches)
  if (!component) throw new TypeError('World projection lost a local component key')
  return Object.freeze({ status: 'resolved', component })
}

export function resolveLocalComponent(
  object: FootprintObject, reference: ComponentReference,
): ComponentReferenceResolution {
  return resolve(object, reference, 'local')
}

export function resolveWorldComponent(
  object: FootprintObject, reference: ComponentReference,
): ComponentReferenceResolution {
  return resolve(object, reference, 'world')
}
