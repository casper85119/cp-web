import { test, expectTypeOf } from 'vitest'
import * as a from '@cp-web/application-core'
import type {
  Board, Lead, Outline, StandardObject, Land, FootprintObject, ObjectKind, PadstackLayer, LayerType,
} from '@cp-web/domain-model'
// @ts-expect-error formal types belong to domain-model
export type { Land } from '@cp-web/application-core'
// @ts-expect-error layer input belongs to application-core
export type { PadstackLayerInput } from '@cp-web/domain-model'
// @ts-expect-error land input belongs to application-core
export type { LandInput } from '@cp-web/domain-model'
// @ts-expect-error no public layer registry
export type { registerLayer } from '@cp-web/application-core'

test('C01 C27 C28 canonical object types and factory ownership', () => {
  expectTypeOf<FootprintObject>().toEqualTypeOf<StandardObject | Land>()
  expectTypeOf<FootprintObject['kind']>().toEqualTypeOf<ObjectKind>()
  expectTypeOf<Extract<StandardObject, Land>>().toBeNever()
  expectTypeOf<a.LandInput>().toEqualTypeOf<Parameters<typeof a.createLand>[0]>()
  expectTypeOf<a.PadstackLayerInput>().toEqualTypeOf<Parameters<typeof a.createPadstackLayer>[0]>()
  expectTypeOf<PadstackLayer['type']>().toEqualTypeOf<LayerType>()
  expectTypeOf(a.renameObject<Outline>).returns.toEqualTypeOf<Outline>()
  expectTypeOf(a.setObjectVisible<Lead>).returns.toEqualTypeOf<Lead>()
  expectTypeOf(a.setObjectLocked<Board>).returns.toEqualTypeOf<Board>()
  expectTypeOf(a.renameObject<Land>).returns.toEqualTypeOf<Land>()
  expectTypeOf(a.setObjectLocked<Land | Lead>).returns.toEqualTypeOf<Land | Lead>()
  expectTypeOf(a.setObjectVisible<Land & { extra: true, pinNumber: '1' }>).returns.toEqualTypeOf<Land>()
})

// Compile-only checks run by tsc.
export function checkLand(value: unknown, item: unknown) {
  a.assertFootprintObject(value)
  expectTypeOf(value).toEqualTypeOf<FootprintObject>()
  a.assertLand(value)
  a.assertPadstackLayer(item)
  expectTypeOf(value).toEqualTypeOf<Land>()
  expectTypeOf(item).toEqualTypeOf<PadstackLayer>()
  // @ts-expect-error immutable identity
  value.primaryLayerId = item.id
  // @ts-expect-error immutable array
  value.layers.push(item)
  // @ts-expect-error immutable layer
  item.visible = true
  // @ts-expect-error no layer name
  void item.name
  // @ts-expect-error no layer pin
  void item.pinNumber
  // @ts-expect-error standard objects only
  a.setObjectPosition(value, value.transform.position)
  // @ts-expect-error standard objects only
  a.setObjectRotation(value, value.transform.rotation)
  // @ts-expect-error standard objects only
  a.resizeObject(value, item.placedShape.shape.parameters)
}

test('D37 world reads and scoped writes', () => {
  expectTypeOf(a.getPadstackLayerWorldTransform).returns.toEqualTypeOf<Land['transform']>()
  expectTypeOf(a.getPadstackLayerWorldComponents).returns.toEqualTypeOf<ReturnType<typeof import('@cp-web/geometry-core').worldComponents>>()
  expectTypeOf(a.getPadstackLayerWorldBounds).returns.toEqualTypeOf<ReturnType<typeof a.getLandWorldBounds>>()
  expectTypeOf(a.setLandPosition).returns.toEqualTypeOf<Land>()
  expectTypeOf(a.setLandRotation).returns.toEqualTypeOf<Land>()
  expectTypeOf(a.setPadstackLayerLocalPosition).parameter(1).toEqualTypeOf<PadstackLayer['id']>()
  expectTypeOf(a.setPadstackLayerLocalRotation).returns.toEqualTypeOf<Land>()
  expectTypeOf(a.resizePadstackLayer).returns.toEqualTypeOf<Land>()
})

export function checkWorld(land: Land) {
  // @ts-expect-error immutable result
  a.getLandWorldBounds(land).minX = land.transform.position.x
  // @ts-expect-error no general replacement
  a.setPlacedShape(land, land.layers[0].placedShape)
  // @ts-expect-error no whole-land resize
  a.resizeLand(land, {})
}
