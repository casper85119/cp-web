import * as api from '@cp-web/application-core'
import { resolveLocalComponent, resolveWorldComponent, setLandPosition, getLandWorldBounds, createLand, createPadstackLayer, assertLand, setLandPinNumber, createLead, setLeadPinNumber, setObjectRotation, assertStandardObject } from '@cp-web/application-core'
import { composeTransforms, placeShape, transform2D, assertPlacedShape, normalizeAngle, createRectangle, localBounds, width } from '@cp-web/geometry-core'
import { decimal } from '@cp-web/shared'
import {
  createComponentReference, equalComponentReferences, point2D, createPadstackLayerId, type Land, type Lead, convertLength, createObjectCommonFields, createObjectId, generateDefaultObjectName,
} from '@cp-web/domain-model'

const rectangle = createRectangle({ width: normalizeAngle(decimal('361')), height: decimal('2') })
const fields = createObjectCommonFields({
  id: createObjectId('550E8400-E29B-41D4-A716-446655440000'),
  name: generateDefaultObjectName(rectangle.kind, []),
})
if (fields.name !== 'Rectangle_1') throw new Error('Unexpected default name')
export const result = convertLength(width(localBounds(rectangle)), 'inch', 'mm').toString()

const zero = decimal('0')
const placedShape = placeShape(rectangle, transform2D(point2D(zero, zero), zero))
assertPlacedShape(placedShape)
const lead = createLead({ ...fields, placedShape })
const rotated: Lead = setObjectRotation(setLeadPinNumber(lead, '01'), decimal('-90'))
assertStandardObject(rotated)
if (rotated.pinNumber !== '01' || !rotated.placedShape.transform.rotation.equals(decimal('270'))) {
  throw new Error('Unexpected lead update')
}

const primary = createPadstackLayer({ id: createPadstackLayerId(fields.id), type: 'Drill', shape: rectangle })
const land: Land = setLandPinNumber(createLand({ ...fields, layers: [primary] }), '01')
assertLand(land)
if (land.primaryLayerId !== primary.id || land.pinNumber !== '01') throw new Error('Unexpected land')
const moved = setLandPosition(land, point2D(decimal('2'), zero))
const world = composeTransforms(moved.transform, primary.placedShape.transform)
if (!world.position.x.equals(decimal('2')) || !getLandWorldBounds(moved).minX.equals(decimal('1.5'))) {
  throw new Error('Unexpected world geometry')
}

const reference = createComponentReference({
  kind: 'land', objectId: land.common.id, layerId: primary.id, componentKey: 'right',
})
if (!equalComponentReferences(reference, createComponentReference(reference)) ||
    resolveLocalComponent(land, reference).status !== 'resolved' ||
    resolveWorldComponent(moved, reference).status !== 'resolved') throw new Error('Unexpected reference result')

const collection = api.addCollectionObject(api.createObjectCollection([]), moved)
api.assertObjectCollection(collection)
const renamed = api.updateCollectionObject(collection, fields.id, { kind: 'renameObject', name: 'Pad' })
if (api.findCollectionObject(renamed, fields.id)?.common.name !== 'Pad' ||
    api.resolveCollectionLocalComponent(renamed, reference).status !== 'resolved' ||
    api.resolveCollectionWorldComponent(renamed, reference).status !== 'resolved' ||
    api.removeCollectionObject(renamed, fields.id).objects.length !== 0) throw new Error('Unexpected collection')

import { screen } from '@cp-web/renderer-2d'
if (screen({ x: 0, y: 0, scale: 1 }, { x: 1, y: 1 }).y !== -1) throw new Error('Renderer axis')
