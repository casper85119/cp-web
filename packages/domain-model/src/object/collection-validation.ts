import { createObjectId, createPadstackLayerId, type ObjectId, type PadstackLayerId } from './object-id.ts'
import { validatePinNumber } from './names.ts'

// Defer duplicate errors until every entry has passed individual validation.
function unique(values: readonly string[], validate: (value: string) => string, label: string) {
  if (!Array.isArray(values)) throw new TypeError('Expected an array of ' + label + ' values')
  const checked: string[] = []
  for (let i = 0; i < values.length; i++) {
    const value = validate(values[i])
    if (value !== '') checked.push(value)
  }
  if (new Set(checked).size !== checked.length) throw new RangeError('Duplicate ' + label)
}

export function validateUniqueObjectIds(ids: readonly ObjectId[]): void {
  unique(ids, createObjectId, 'object ID')
}

export function validateUniquePadstackLayerIds(ids: readonly PadstackLayerId[]): void {
  unique(ids, createPadstackLayerId, 'padstack layer ID')
}

/** Supply Lead and Land numbers in separate calls. */
export function validateUniquePinNumbers(pinNumbers: readonly string[]): void {
  unique(pinNumbers, value => {
    validatePinNumber(value)
    return value
  }, 'pin number')
}
