import type { ObjectCommonFields } from './object/common-fields.ts'
import type { PadstackLayerId } from './object/object-id.ts'
import type { PlacedShape, Transform2D } from './shape.ts'
import type { StandardObjectByKind } from './standard-object.ts'

export type LayerType =
  | 'Top' | 'Bottom'
  | 'Soldermask_Top' | 'Soldermask_Bottom'
  | 'Pastemask_Top' | 'Pastemask_Bottom'
  | 'Internal' | 'Drill'

export interface PadstackLayer {
  readonly id: PadstackLayerId
  readonly type: LayerType
  readonly visible: boolean
  readonly locked: boolean
  /** Coordinates are local to the owning Land. */
  readonly placedShape: PlacedShape
}

export interface Land {
  readonly kind: 'land'
  readonly common: ObjectCommonFields
  readonly pinNumber: string
  /** World transform. Layer world coordinates are not stored. */
  readonly transform: Transform2D
  readonly primaryLayerId: PadstackLayerId
  readonly layers: readonly PadstackLayer[]
}

export interface ObjectByKind extends StandardObjectByKind {
  readonly land: Land
}
export type FootprintObject = ObjectByKind[keyof ObjectByKind]
