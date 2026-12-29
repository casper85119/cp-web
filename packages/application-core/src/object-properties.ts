import {
  renameObjectCommonFields, setObjectCommonFieldsLocked, setObjectCommonFieldsVisible,
  type ObjectByKind, type FootprintObject, type ObjectCommonFields,
} from '@cp-web/domain-model'
import { assertFootprintObject, register } from './provenance.ts'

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
