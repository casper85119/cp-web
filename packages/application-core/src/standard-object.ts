import type { DecimalValue } from '@cp-web/shared'
import {
  createObjectCommonFields, validatePinNumber,
  type StandardObject, type ObjectByKind, type FootprintObject, type Outline, type Lead, type Board,
  type ObjectCommonFieldsInput, type PlacedShape, type Point2D, type Shape,
} from '@cp-web/domain-model'
import {
  assertPlacedShape, withPosition, withRotation, resizeShape, type ResizeAnchor,
} from '@cp-web/geometry-core'
import { assertStandardObject, register } from './provenance.ts'
import { pointSnapshot, resizeSnapshot, samePlacement } from './geometry-input.ts'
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

// The candidate has already passed geometry-core, including numeric guards.
function changeGeometry<T extends StandardObject>(object: T, placedShape: PlacedShape): Updated<T>
function changeGeometry(object: StandardObject, placedShape: PlacedShape): StandardObject {
  requireUnlocked(object)
  if (samePlacement(object.placedShape, placedShape)) return object
  return register({ ...object, placedShape })
}

export function setObjectPosition<T extends StandardObject>(object: T, position: Point2D): Updated<T> {
  assertStandardObject(object)
  const point = pointSnapshot(position)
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
  const { sizes, axes } = resizeSnapshot(kind, parameters, anchor)
  return changeGeometry(object, resizeShape(object.placedShape, sizes, axes))
}
