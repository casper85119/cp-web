declare const objectId: unique symbol
declare const layerId: unique symbol
export type ObjectId = string & { readonly [objectId]: true }
export type PadstackLayerId = string & { readonly [layerId]: true }

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function normalizeId(value: unknown, label: string) {
  if (typeof value !== 'string' || value.length !== 36 || !uuidV4.test(value)) {
    throw new TypeError('Expected UUID v4 for ' + label)
  }
  return value.toLowerCase()
}

export function createObjectId(value: unknown): ObjectId {
  return normalizeId(value, 'object ID') as ObjectId
}

export function createPadstackLayerId(value: unknown): PadstackLayerId {
  return normalizeId(value, 'padstack layer ID') as PadstackLayerId
}
