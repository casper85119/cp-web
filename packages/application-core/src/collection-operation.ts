import type { DecimalValue } from '@cp-web/shared'
import type { FootprintObject, LayerType, PadstackLayer, PadstackLayerId, Point2D, Shape } from '@cp-web/domain-model'
import type { ResizeAnchor } from '@cp-web/geometry-core'
import { assertLand, assertStandardObject } from './provenance.ts'
import { snapshot } from './snapshot.ts'
import { renameObject, setObjectVisible, setObjectLocked } from './object-properties.ts'
import { resizeObject, setLeadPinNumber, setObjectPosition, setObjectRotation } from './standard-object.ts'
import {
  addPadstackLayer, removePadstackLayer, reorderPadstackLayers, setLandPinNumber,
  setPadstackLayerType, setPadstackLayerVisible, setPadstackLayerLocked,
} from './land.ts'
import {
  resizePadstackLayer, setLandPosition, setLandRotation, setPadstackLayerLocalPosition, setPadstackLayerLocalRotation,
} from './land-geometry.ts'

interface Fields {
  name: string
  visible: boolean
  locked: boolean
  pinNumber: string
  position: Point2D
  rotation: DecimalValue
  parameters: Shape['parameters']
  anchor?: ResizeAnchor | undefined
  layer: PadstackLayer
  layerId: PadstackLayerId
  ids: readonly PadstackLayerId[]
  type: LayerType
}

// Keep the public union and runtime field lists in sync.
const fields = {
  renameObject: ['name'],
  setObjectVisible: ['visible'],
  setObjectLocked: ['locked'],
  setLeadPinNumber: ['pinNumber'],
  setLandPinNumber: ['pinNumber'],
  setObjectPosition: ['position'],
  setObjectRotation: ['rotation'],
  resizeObject: ['parameters', 'anchor'],
  setLandPosition: ['position'],
  setLandRotation: ['rotation'],
  addPadstackLayer: ['layer'],
  removePadstackLayer: ['layerId'],
  reorderPadstackLayers: ['ids'],
  setPadstackLayerType: ['layerId', 'type'],
  setPadstackLayerVisible: ['layerId', 'visible'],
  setPadstackLayerLocked: ['layerId', 'locked'],
  setPadstackLayerLocalPosition: ['layerId', 'position'],
  setPadstackLayerLocalRotation: ['layerId', 'rotation'],
  resizePadstackLayer: ['layerId', 'parameters', 'anchor'],
} as const satisfies Record<string, readonly (keyof Fields)[]>

type Kind = keyof typeof fields
export type CollectionObjectOperation = {
  [K in Kind]: Readonly<{ kind: K } & Pick<Fields, typeof fields[K][number]>>
}[Kind]

const payloadKeys = [...new Set(Object.values(fields).flat())]

export function captureOperation(input: CollectionObjectOperation): CollectionObjectOperation {
  // Read kind first, then capture all declared own fields once, including optional ones.
  const op = snapshot(input, ['kind'], payloadKeys, ['id', 'object', 'collection', 'patch', 'replacement'])
  if (typeof op.kind !== 'string' || !Object.hasOwn(fields, op.kind)) throw new TypeError('Unknown operation')
  const allowed: readonly string[] = fields[op.kind]
  for (const key of payloadKeys) {
    if (Object.hasOwn(op, key) ? !allowed.includes(key) : key !== 'anchor' && allowed.includes(key)) {
      throw new TypeError('Unexpected or missing operation field: ' + key)
    }
  }
  if ('anchor' in op && op.anchor === null) throw new TypeError('Invalid anchor')
  return op
}

export function applyOperation(object: FootprintObject, op: CollectionObjectOperation): FootprintObject {
  switch (op.kind) {
    case 'renameObject': return renameObject(object, op.name)
    case 'setObjectVisible': return setObjectVisible(object, op.visible)
    case 'setObjectLocked': return setObjectLocked(object, op.locked)
    case 'setLeadPinNumber':
      if (object.kind !== 'lead') throw new TypeError('Expected a lead')
      return setLeadPinNumber(object, op.pinNumber)
    case 'setObjectPosition':
      assertStandardObject(object)
      return setObjectPosition(object, op.position)
    case 'setObjectRotation':
      assertStandardObject(object)
      return setObjectRotation(object, op.rotation)
    case 'resizeObject':
      assertStandardObject(object)
      return resizeObject(object, op.parameters, op.anchor)
  }
  assertLand(object)
  switch (op.kind) {
    case 'setLandPinNumber': return setLandPinNumber(object, op.pinNumber)
    case 'setLandPosition': return setLandPosition(object, op.position)
    case 'setLandRotation': return setLandRotation(object, op.rotation)
    case 'addPadstackLayer': return addPadstackLayer(object, op.layer)
    case 'removePadstackLayer': return removePadstackLayer(object, op.layerId)
    case 'reorderPadstackLayers': return reorderPadstackLayers(object, op.ids)
    case 'setPadstackLayerType': return setPadstackLayerType(object, op.layerId, op.type)
    case 'setPadstackLayerVisible': return setPadstackLayerVisible(object, op.layerId, op.visible)
    case 'setPadstackLayerLocked': return setPadstackLayerLocked(object, op.layerId, op.locked)
    case 'setPadstackLayerLocalPosition': return setPadstackLayerLocalPosition(object, op.layerId, op.position)
    case 'setPadstackLayerLocalRotation': return setPadstackLayerLocalRotation(object, op.layerId, op.rotation)
    case 'resizePadstackLayer': return resizePadstackLayer(object, op.layerId, op.parameters, op.anchor)
  }
}
