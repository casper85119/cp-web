import { expect, expectTypeOf, test } from 'vitest'
import * as a from '@cp-web/application-core'
import { assertPlacedShape } from '@cp-web/geometry-core'
import type { Lead, Board, Outline, StandardObject, StandardObjectKind, PlacedShape } from '@cp-web/domain-model'
// @ts-expect-error domain-model owns the entity type
export type { Lead as WrongLead } from '@cp-web/application-core'
// @ts-expect-error application-core owns the input type
export type { LeadInput as WrongInput } from '@cp-web/domain-model'
// @ts-expect-error private registration is not exported
export type { register } from '@cp-web/application-core'

test('AC01,21,34–36 public surface and kind mapping', () => {
  expect(Object.keys(a).sort()).toEqual(['assertStandardObject', 'createBoard', 'createLead', 'createOutline',
    'resolveLocalComponent', 'resolveWorldComponent',
    'createObjectCollection', 'assertObjectCollection', 'addCollectionObject', 'removeCollectionObject',
    'findCollectionObject', 'updateCollectionObject', 'resolveCollectionLocalComponent', 'resolveCollectionWorldComponent',
    'renameObject', 'resizeObject', 'setLeadPinNumber', 'setObjectLocked', 'setObjectPosition',
    'setObjectRotation', 'setObjectVisible',
    'createLand', 'createPadstackLayer', 'assertLand', 'assertFootprintObject', 'assertPadstackLayer',
    'setLandPinNumber', 'addPadstackLayer', 'removePadstackLayer', 'reorderPadstackLayers',
    'setPadstackLayerType', 'setPadstackLayerVisible', 'setPadstackLayerLocked',
    'getPadstackLayerWorldTransform', 'getPadstackLayerWorldComponents', 'getPadstackLayerWorldBounds',
    'getLandWorldBounds', 'setLandPosition', 'setLandRotation', 'setPadstackLayerLocalPosition',
    'setPadstackLayerLocalRotation', 'resizePadstackLayer',
    'isPadstackLayerEffectivelyVisible', 'isPadstackLayerEffectivelyLocked'].sort())
  expectTypeOf<StandardObjectKind>().toEqualTypeOf<'lead' | 'board' | 'outline'>()
  expectTypeOf(a.createLead).parameter(0).toEqualTypeOf<a.LeadInput>()
  expectTypeOf(a.createBoard).parameter(0).toEqualTypeOf<a.StandardObjectInput>()
  expectTypeOf(a.renameObject<Outline>).returns.toEqualTypeOf<Outline>()
  expectTypeOf(a.setObjectLocked<Lead>).returns.toEqualTypeOf<Lead>()
  expectTypeOf(a.setObjectVisible<Board>).returns.toEqualTypeOf<Board>()
  expectTypeOf(a.setObjectPosition<Outline | Lead>).returns.toEqualTypeOf<Outline | Lead>()
  expectTypeOf(a.setObjectRotation<Lead & { extra: true }>).returns.toEqualTypeOf<Lead>()
  expectTypeOf(a.resizeObject<StandardObject>).returns.toEqualTypeOf<StandardObject>()
})

// Compile-only checks, included by tests/tsconfig.json.
export function checkTypes(value: unknown, placement: unknown, outline: Outline) {
  a.assertStandardObject(value)
  assertPlacedShape(placement)
  expectTypeOf(value).toEqualTypeOf<StandardObject>()
  expectTypeOf(placement).toEqualTypeOf<PlacedShape>()
  // @ts-expect-error readonly composition
  value.placedShape = placement
  // @ts-expect-error lead only
  a.setLeadPinNumber(outline, '1')
  // @ts-expect-error number is not a DecimalValue
  a.setObjectRotation(outline, 90)
}

export function collectionTypes(value: unknown, op: a.CollectionObjectOperation, outline: Outline) {
  a.assertObjectCollection(value)
  // @ts-expect-error readonly collection
  value.objects = []
  // @ts-expect-error immutable sequence
  value.objects.push(outline)
  // @ts-expect-error readonly discriminant
  op.kind = 'renameObject'
  if (op.kind === 'renameObject') {
    // @ts-expect-error readonly payload
    op.name = 'B'
  }
  // @ts-expect-error no replacement
  a.updateCollectionObject(value, outline.common.id, { kind: 'replace', object: outline })
  // @ts-expect-error layer ID required
  a.updateCollectionObject(value, outline.common.id, { kind: 'removePadstackLayer' })
  // @ts-expect-error wrong variant payload
  a.updateCollectionObject(value, outline.common.id, { kind: 'renameObject', visible: true })
}
