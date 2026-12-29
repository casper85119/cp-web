import { createObjectId, createPadstackLayerId, type ObjectId, type PadstackLayerId } from './object/object-id.ts'
import type { ShapeComponentKey } from './shape.ts'

export type StandardComponentReference = Readonly<{
  kind: 'standard'
  objectId: ObjectId
  componentKey: ShapeComponentKey
}>

export type LandComponentReference = Readonly<{
  kind: 'land'
  objectId: ObjectId
  layerId: PadstackLayerId
  componentKey: ShapeComponentKey
}>

export type ComponentReference = StandardComponentReference | LandComponentReference

function field(input: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(input, key)
  if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) {
    throw new TypeError('Expected enumerable data field: ' + key)
  }
  return descriptor.value
}

export function createComponentReference(input: unknown): ComponentReference {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Expected reference record')
  const kind = field(input, 'kind')
  if (kind !== 'standard' && kind !== 'land') throw new TypeError('Invalid reference kind')
  // Each required key is checked individually. Count symbols and hidden extras too.
  if (Reflect.ownKeys(input).length !== (kind === 'land' ? 4 : 3) ||
      (kind === 'standard' && 'layerId' in input)) throw new TypeError('Unexpected reference fields')
  const objectId = createObjectId(field(input, 'objectId'))
  const componentKey = field(input, 'componentKey')
  if (componentKey !== 'arc' && componentKey !== 'bottom' && componentKey !== 'right' &&
      componentKey !== 'top' && componentKey !== 'left') throw new TypeError('Invalid component key')
  if (kind === 'standard') return Object.freeze({ kind, objectId, componentKey })
  const layerId = createPadstackLayerId(field(input, 'layerId'))
  return Object.freeze({ kind, objectId, layerId, componentKey })
}

export function equalComponentReferences(a: ComponentReference, b: ComponentReference): boolean {
  const left = createComponentReference(a)
  const right = createComponentReference(b)
  return left.objectId === right.objectId && left.componentKey === right.componentKey &&
    (left.kind === 'standard' ? right.kind === 'standard' :
      right.kind === 'land' && left.layerId === right.layerId)
}
