import { createObjectId, type ObjectId } from './object-id.ts'
import { validateObjectName } from './names.ts'

export type ObjectKind = 'outline' | 'lead' | 'land' | 'board'

export interface ObjectCommonFieldsInput {
  readonly id: ObjectId
  readonly name: string
  readonly visible?: boolean | undefined
  readonly locked?: boolean | undefined
}

export interface ObjectCommonFields {
  readonly id: ObjectId
  readonly name: string
  readonly visible: boolean
  readonly locked: boolean
}

function checkFlag(value: unknown, field: string) {
  if (typeof value !== 'boolean') throw new TypeError('Expected boolean ' + field)
}

export function createObjectCommonFields(input: ObjectCommonFieldsInput): ObjectCommonFields {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Expected common fields')
  const { id, name, visible = true, locked = false } = input
  const normalized = createObjectId(id)
  validateObjectName(name)
  checkFlag(visible, 'visible')
  checkFlag(locked, 'locked')
  return Object.freeze({ id: normalized, name, visible, locked })
}

// A frozen accessor can still return changing data. Require four enumerable own data
// properties before reading any value or returning the original on a no-op.
const keys = ['id', 'name', 'visible', 'locked'] as const
function checkSource(fields: ObjectCommonFields) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) ||
      !Object.isFrozen(fields) || Reflect.ownKeys(fields).length !== keys.length) {
    throw new TypeError('Expected frozen common fields')
  }
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(fields, key)
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || descriptor.enumerable !== true) {
      throw new TypeError('Invalid field: ' + key)
    }
  }
  if (createObjectId(fields.id) !== fields.id) throw new TypeError('Expected lowercase object ID')
  validateObjectName(fields.name)
  checkFlag(fields.visible, 'visible')
  checkFlag(fields.locked, 'locked')
}

export function renameObjectCommonFields(fields: ObjectCommonFields, name: string): ObjectCommonFields {
  checkSource(fields)
  validateObjectName(name)
  if (fields.locked) throw new RangeError('Cannot rename a locked object')
  if (fields.name === name) return fields
  return Object.freeze({ id: fields.id, name, visible: fields.visible, locked: fields.locked })
}

export function setObjectCommonFieldsVisible(fields: ObjectCommonFields, visible: boolean): ObjectCommonFields {
  checkSource(fields)
  checkFlag(visible, 'visible')
  if (fields.visible === visible) return fields
  return Object.freeze({ id: fields.id, name: fields.name, visible, locked: fields.locked })
}

export function setObjectCommonFieldsLocked(fields: ObjectCommonFields, locked: boolean): ObjectCommonFields {
  checkSource(fields)
  checkFlag(locked, 'locked')
  if (fields.locked === locked) return fields
  return Object.freeze({ id: fields.id, name: fields.name, visible: fields.visible, locked })
}
