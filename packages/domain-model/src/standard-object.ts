import type { ObjectCommonFields } from './object/common-fields.ts'
import type { PlacedShape } from './shape.ts'

interface StandardFields {
  readonly common: ObjectCommonFields
  readonly placedShape: PlacedShape
}

export interface Outline extends StandardFields { readonly kind: 'outline' }
export interface Board extends StandardFields { readonly kind: 'board' }
export interface Lead extends StandardFields {
  readonly kind: 'lead'
  readonly pinNumber: string
}

export interface StandardObjectByKind {
  readonly outline: Outline
  readonly lead: Lead
  readonly board: Board
}
export type StandardObjectKind = keyof StandardObjectByKind
export type StandardObject = StandardObjectByKind[StandardObjectKind]
