import {
  createObjectId, createComponentReference, validateUniqueObjectIds, validateUniquePadstackLayerIds,
  validateUniquePinNumbers, type ComponentReference, type FootprintObject, type ObjectCollection, type ObjectId,
} from '@cp-web/domain-model'
import { assertFootprintObject } from './provenance.ts'
import { arraySnapshot } from './snapshot.ts'
import { captureOperation, applyOperation, type CollectionObjectOperation } from './collection-operation.ts'
import { resolveLocalComponent, resolveWorldComponent, type ComponentReferenceResolution } from './component-reference.ts'

const collections = new WeakSet<ObjectCollection>()

export function assertObjectCollection(value: unknown): asserts value is ObjectCollection {
  if (!collections.has(value as ObjectCollection)) throw new TypeError('Expected a registered collection')
}

// Only private, dense arrays reach this point. Registered Lands already own validated layers.
function candidate(objects: FootprintObject[]): ObjectCollection {
  for (const object of objects) assertFootprintObject(object)
  validateUniqueObjectIds(objects.map(object => object.common.id))
  const lands = objects.filter(object => object.kind === 'land')
  validateUniquePadstackLayerIds(lands.flatMap(land => land.layers.map(layer => layer.id)))
  validateUniquePinNumbers(lands.map(land => land.pinNumber))
  validateUniquePinNumbers(objects.filter(object => object.kind === 'lead').map(lead => lead.pinNumber))
  const collection = Object.freeze({ objects: Object.freeze(objects) })
  collections.add(collection)
  return collection
}

export function createObjectCollection(objects: readonly FootprintObject[]): ObjectCollection {
  return candidate(arraySnapshot(objects))
}

function lookup(collection: ObjectCollection, id: ObjectId) {
  return collection.objects.find(object => object.common.id === id)
}

export function findCollectionObject(collection: ObjectCollection, id: ObjectId): FootprintObject | undefined {
  assertObjectCollection(collection)
  return lookup(collection, createObjectId(id))
}

function target(collection: ObjectCollection, id: ObjectId) {
  const object = lookup(collection, id)
  if (!object) throw new RangeError('Unknown object ID')
  return object
}

export function addCollectionObject(collection: ObjectCollection, object: FootprintObject): ObjectCollection {
  assertObjectCollection(collection)
  return candidate([...collection.objects, object])
}

export function removeCollectionObject(collection: ObjectCollection, id: ObjectId): ObjectCollection {
  assertObjectCollection(collection)
  const current = target(collection, createObjectId(id))
  if (current.common.locked || (current.kind === 'land' && current.layers.some(layer => layer.locked))) {
    throw new RangeError('Cannot remove a locked object or layer')
  }
  return candidate(collection.objects.filter(object => object !== current))
}

export function updateCollectionObject(
  collection: ObjectCollection, id: ObjectId, operation: CollectionObjectOperation,
): ObjectCollection {
  assertObjectCollection(collection)
  const normalized = createObjectId(id)
  const input = captureOperation(operation)
  const current = target(collection, normalized)
  const next = applyOperation(current, input)
  if (next === current) return collection
  return candidate(collection.objects.map(object => object === current ? next : object))
}

export type CollectionComponentReferenceResolution =
  | ComponentReferenceResolution
  | Readonly<{ status: 'invalid', reason: 'object-not-found' }>

function resolve(
  collection: ObjectCollection, reference: ComponentReference, resolver: typeof resolveLocalComponent,
): CollectionComponentReferenceResolution {
  assertObjectCollection(collection)
  const ref = createComponentReference(reference)
  const object = lookup(collection, ref.objectId)
  if (!object) return Object.freeze({ status: 'invalid', reason: 'object-not-found' })
  return resolver(object, ref)
}

export function resolveCollectionLocalComponent(
  collection: ObjectCollection, reference: ComponentReference,
): CollectionComponentReferenceResolution {
  return resolve(collection, reference, resolveLocalComponent)
}

export function resolveCollectionWorldComponent(
  collection: ObjectCollection, reference: ComponentReference,
): CollectionComponentReferenceResolution {
  return resolve(collection, reference, resolveWorldComponent)
}
