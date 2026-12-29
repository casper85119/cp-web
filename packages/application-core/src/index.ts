import type { DecimalValue } from '@cp-web/shared'
import {
  createObjectCommonFields, renameObjectCommonFields, setObjectCommonFieldsLocked,
  setObjectCommonFieldsVisible, validatePinNumber, equal2D,
  type StandardObject, type ObjectByKind, type FootprintObject, type Outline, type Lead, type Board,
  type ObjectCommonFieldsInput, type ObjectCommonFields, type PlacedShape, type Point2D, type Shape,
} from '@cp-web/domain-model'
import {
  assertPlacedShape, withPosition, withRotation, resizeShape, type ResizeAnchor,
} from '@cp-web/geometry-core'
import { assertFootprintObject, assertStandardObject, register } from './provenance.ts'
import { snapshot } from './snapshot.ts'

export interface StandardObjectInput extends ObjectCommonFieldsInput {
  readonly placedShape: PlacedShape
}
export interface LeadInput extends StandardObjectInput {
  readonly pinNumber?: string | undefined
}

function prepare(input: LeadInput, lead: boolean) {
  const data = snapshot(input, ['id', 'name', 'placedShape'],
    lead ? ['visible', 'locked', 'pinNumber'] : ['visible', 'locked'],
    lead ? ['kind', 'common'] : ['kind', 'common', 'pinNumber'])
  const { placedShape, pinNumber = '' } = data
  assertPlacedShape(placedShape)
  return { common: createObjectCommonFields(data), placedShape, pinNumber }
}

export function createOutline(input: StandardObjectInput): Outline {
  const { common, placedShape } = prepare(input, false)
  return register({ kind: 'outline', common, placedShape })
}

export function createBoard(input: StandardObjectInput): Board {
  const { common, placedShape } = prepare(input, false)
  return register({ kind: 'board', common, placedShape })
}

export function createLead(input: LeadInput): Lead {
  const { common, placedShape, pinNumber } = prepare(input, true)
  validatePinNumber(pinNumber)
  return register({ kind: 'lead', common, placedShape, pinNumber })
}

type Updated<T extends FootprintObject> = ObjectByKind[T['kind']]

function changeCommon<T extends FootprintObject>(object: T, common: ObjectCommonFields): Updated<T>
function changeCommon(object: FootprintObject, common: ObjectCommonFields): FootprintObject {
  return common === object.common ? object : register({ ...object, common })
}

export function renameObject<T extends FootprintObject>(object: T, name: string): Updated<T> {
  assertFootprintObject(object)
  return changeCommon(object, renameObjectCommonFields(object.common, name))
}

export function setObjectVisible<T extends FootprintObject>(object: T, visible: boolean): Updated<T> {
  assertFootprintObject(object)
  return changeCommon(object, setObjectCommonFieldsVisible(object.common, visible))
}

export function setObjectLocked<T extends FootprintObject>(object: T, locked: boolean): Updated<T> {
  assertFootprintObject(object)
  return changeCommon(object, setObjectCommonFieldsLocked(object.common, locked))
}

function requireUnlocked(object: StandardObject) {
  if (object.common.locked) throw new RangeError('Cannot modify a locked object')
}

export function setLeadPinNumber(object: Lead, pinNumber: string): Lead {
  assertStandardObject(object)
  if (object.kind !== 'lead') throw new TypeError('Expected a lead')
  validatePinNumber(pinNumber)
  requireUnlocked(object)
  return pinNumber === object.pinNumber ? object : register({ ...object, pinNumber })
}

function sameShape(a: Shape, b: Shape) {
  if (a.kind !== b.kind) return false
  if (a.kind === 'circle' || b.kind === 'circle') {
    return a.kind === 'circle' && b.kind === 'circle' && a.parameters.radius.equals(b.parameters.radius)
  }
  return a.parameters.width.equals(b.parameters.width) && a.parameters.height.equals(b.parameters.height) &&
    (a.kind !== 'dShape' || (b.kind === 'dShape' && a.parameters.direction === b.parameters.direction))
}

// The candidate has already passed geometry-core, including numeric guards.
function changeGeometry<T extends StandardObject>(object: T, placedShape: PlacedShape): Updated<T>
function changeGeometry(object: StandardObject, placedShape: PlacedShape): StandardObject {
  requireUnlocked(object)
  const before = object.placedShape
  if (equal2D(before.transform.position, placedShape.transform.position) &&
      before.transform.rotation.equals(placedShape.transform.rotation) &&
      sameShape(before.shape, placedShape.shape)) return object
  return register({ ...object, placedShape })
}

export function setObjectPosition<T extends StandardObject>(object: T, position: Point2D): Updated<T> {
  assertStandardObject(object)
  const point = snapshot(position, ['kind', 'x', 'y'])
  return changeGeometry(object, withPosition(object.placedShape, point))
}

export function setObjectRotation<T extends StandardObject>(object: T, rotation: DecimalValue): Updated<T> {
  assertStandardObject(object)
  return changeGeometry(object, withRotation(object.placedShape, rotation))
}

export function resizeObject<T extends StandardObject>(
  object: T, parameters: Shape['parameters'], anchor?: ResizeAnchor,
): Updated<T> {
  assertStandardObject(object)
  const kind = object.placedShape.shape.kind
  const dimensions = kind === 'circle' ? ['radius'] :
    kind === 'dShape' ? ['width', 'height', 'direction'] : ['width', 'height']
  const otherDimensions = ['width', 'height', 'direction', 'radius'].filter(key => !dimensions.includes(key))
  const sizes = snapshot(parameters, dimensions, [], otherDimensions)
  const axes = anchor === undefined ? undefined : snapshot(anchor, [], ['x', 'y'])
  return changeGeometry(object, resizeShape(object.placedShape, sizes, axes))
}

export { assertFootprintObject, assertStandardObject, assertLand } from './provenance.ts'
export {
  type PadstackLayerInput, type LandInput, createPadstackLayer, createLand, assertPadstackLayer,
  setLandPinNumber, addPadstackLayer, removePadstackLayer, reorderPadstackLayers,
  setPadstackLayerType, setPadstackLayerVisible, setPadstackLayerLocked,
  isPadstackLayerEffectivelyVisible, isPadstackLayerEffectivelyLocked,
} from './land.ts'
