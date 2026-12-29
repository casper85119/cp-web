import { decimal } from '@cp-web/shared'
import {
  createObjectCommonFields, createPadstackLayerId, point2D, validatePinNumber, validateUniquePadstackLayerIds,
  type Land, type LayerType, type ObjectCommonFieldsInput, type PadstackLayer, type PadstackLayerId,
  type Shape, type Transform2D,
} from '@cp-web/domain-model'
import { placeShape, transform2D } from '@cp-web/geometry-core'
import { assertLand, register } from './provenance.ts'
import { arraySnapshot, snapshot } from './snapshot.ts'

export interface PadstackLayerInput {
  readonly id: PadstackLayerId
  readonly type: LayerType
  readonly shape: Shape
  readonly transform?: Transform2D | undefined
  readonly visible?: boolean | undefined
  readonly locked?: boolean | undefined
}

export interface LandInput extends ObjectCommonFieldsInput {
  readonly pinNumber?: string | undefined
  readonly transform?: Transform2D | undefined
  readonly layers: readonly PadstackLayer[]
}

const types: readonly LayerType[] = [
  'Top', 'Bottom', 'Soldermask_Top', 'Soldermask_Bottom',
  'Pastemask_Top', 'Pastemask_Bottom', 'Internal', 'Drill',
]
const zero = decimal('0')
const registeredLayers = new WeakSet<PadstackLayer>()

function registerLayer(layer: PadstackLayer) {
  Object.freeze(layer)
  registeredLayers.add(layer)
  return layer
}

export function assertPadstackLayer(value: unknown): asserts value is PadstackLayer {
  if (!registeredLayers.has(value as PadstackLayer)) throw new TypeError('Expected a registered layer')
}

function transform(input?: Transform2D) {
  if (input === undefined) return transform2D(point2D(zero, zero), zero)
  const { position, rotation } = snapshot(input, ['position', 'rotation'])
  return transform2D(snapshot(position, ['kind', 'x', 'y']), rotation)
}

function checkType(type: LayerType) {
  if (!types.includes(type)) throw new TypeError('Unknown layer type')
}

function checkFlag(value: boolean) {
  if (typeof value !== 'boolean') throw new TypeError('Expected boolean')
}

export function createPadstackLayer(input: PadstackLayerInput): PadstackLayer {
  const data = snapshot(input, ['id', 'type', 'shape'], ['transform', 'visible', 'locked'],
    ['placedShape', 'name', 'pinNumber'])
  const { type, visible = true, locked = false } = data
  const id = createPadstackLayerId(data.id)
  checkType(type)
  checkFlag(visible)
  checkFlag(locked)
  const placedShape = placeShape(data.shape, transform(data.transform))
  return registerLayer({ id, type, visible, locked, placedShape })
}

function checkCollection(layers: readonly PadstackLayer[]) {
  if (layers.length < 1 || layers.length > types.length) throw new RangeError('Invalid layer count')
  validateUniquePadstackLayerIds(layers.map(layer => layer.id))
  if (new Set(layers.map(layer => layer.type)).size !== layers.length) throw new RangeError('Duplicate layer type')
}

export function createLand(input: LandInput): Land {
  const data = snapshot(input, ['id', 'name', 'layers'], ['pinNumber', 'transform', 'visible', 'locked'],
    ['kind', 'common', 'primaryLayerId'])
  const common = createObjectCommonFields(data)
  const { pinNumber = '' } = data
  validatePinNumber(pinNumber)
  const world = transform(data.transform)
  const layers = arraySnapshot(data.layers)
  for (const layer of layers) assertPadstackLayer(layer)
  checkCollection(layers)
  // Only creation gives the first array element primary status.
  const primary = layers[0]
  const { x, y } = primary.placedShape.transform.position
  if (!x.equals(zero) || !y.equals(zero)) throw new RangeError('Primary layer must be centered')
  return register({
    kind: 'land', common, pinNumber, transform: world,
    primaryLayerId: primary.id, layers: Object.freeze(layers),
  })
}

export function checkUnlocked(land: Land) {
  if (land.common.locked) throw new RangeError('Land is locked')
}

export function target(land: Land, id: PadstackLayerId) {
  const normalized = createPadstackLayerId(id)
  const layer = land.layers.find(item => item.id === normalized)
  if (!layer) throw new RangeError('Unknown layer ID')
  return layer
}

export function setLandPinNumber(land: Land, pinNumber: string): Land {
  assertLand(land)
  validatePinNumber(pinNumber)
  checkUnlocked(land)
  return pinNumber === land.pinNumber ? land : register({ ...land, pinNumber })
}

// Only pass newly allocated arrays of registered layers with the same primary.
function withLayers(land: Land, layers: PadstackLayer[], transform = land.transform): Land {
  return register({ ...land, transform, layers: Object.freeze(layers) })
}

export function addPadstackLayer(land: Land, layer: PadstackLayer): Land {
  assertLand(land)
  assertPadstackLayer(layer)
  const layers = [...land.layers, layer]
  checkCollection(layers)
  checkUnlocked(land)
  return withLayers(land, layers)
}

export function removePadstackLayer(land: Land, id: PadstackLayerId): Land {
  assertLand(land)
  const layer = target(land, id)
  if (layer.id === land.primaryLayerId) throw new RangeError('Cannot remove the primary layer')
  checkUnlocked(land)
  if (layer.locked) throw new RangeError('Layer is locked')
  return withLayers(land, land.layers.filter(item => item !== layer))
}

export function reorderPadstackLayers(land: Land, ids: readonly PadstackLayerId[]): Land {
  assertLand(land)
  const order = arraySnapshot(ids).map(createPadstackLayerId)
  if (order.length !== land.layers.length) throw new RangeError('Expected a complete ordering')
  validateUniquePadstackLayerIds(order)
  const layers = order.map(id => target(land, id))
  checkUnlocked(land)
  return layers.every((layer, i) => layer === land.layers[i]) ? land : withLayers(land, layers)
}

export function edit(land: Land, current: PadstackLayer, next: PadstackLayer, transform = land.transform) {
  const layer = registerLayer(next)
  return withLayers(land, land.layers.map(item => item === current ? layer : item), transform)
}

export function setPadstackLayerType(land: Land, id: PadstackLayerId, type: LayerType): Land {
  assertLand(land)
  checkType(type)
  const layer = target(land, id)
  if (land.layers.some(item => item !== layer && item.type === type)) throw new RangeError('Duplicate layer type')
  checkUnlocked(land)
  if (layer.locked) throw new RangeError('Layer is locked')
  return layer.type === type ? land : edit(land, layer, { ...layer, type })
}

export function setPadstackLayerVisible(land: Land, id: PadstackLayerId, visible: boolean): Land {
  assertLand(land)
  checkFlag(visible)
  const layer = target(land, id)
  return layer.visible === visible ? land : edit(land, layer, { ...layer, visible })
}

export function setPadstackLayerLocked(land: Land, id: PadstackLayerId, locked: boolean): Land {
  assertLand(land)
  checkFlag(locked)
  const layer = target(land, id)
  checkUnlocked(land)
  return layer.locked === locked ? land : edit(land, layer, { ...layer, locked })
}

export function isPadstackLayerEffectivelyVisible(land: Land, id: PadstackLayerId): boolean {
  assertLand(land)
  const layer = target(land, id)
  return land.common.visible && layer.visible
}

export function isPadstackLayerEffectivelyLocked(land: Land, id: PadstackLayerId): boolean {
  assertLand(land)
  const layer = target(land, id)
  return land.common.locked || layer.locked
}
