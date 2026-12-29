// Capture only the declared fields. The receiving domain/geometry operation
// validates values; never read them again through the caller's object.
export function snapshot<T extends object>(
  input: T, required: readonly string[], optional: readonly string[] = [], forbidden: readonly string[] = [],
): T {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Expected record')
  const allowed = [...required, ...optional]
  const keys = Reflect.ownKeys(input)
  if (keys.some(key => typeof key !== 'string' || !allowed.includes(key)) ||
      forbidden.some(key => key in input)) throw new TypeError('Unexpected field')

  const result: Record<string, unknown> = Object.create(null)
  for (const key of allowed) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key)
    if (!descriptor) {
      if (required.includes(key) || key in input || keys.includes(key)) throw new TypeError('Missing own ' + key)
      continue
    }
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new TypeError('Invalid ' + key)
    result[key] = descriptor.value
  }
  return result as T
}

// A dense array has exactly one own key per index plus its native length.
// Check cardinality first so a large sparse length cannot drive allocation.
export function arraySnapshot<T>(input: readonly T[]): T[] {
  if (!Array.isArray(input)) throw new TypeError('Expected an array')
  const length = Object.getOwnPropertyDescriptor(input, 'length')?.value
  if (Reflect.ownKeys(input).length !== length + 1) throw new TypeError('Unexpected array keys')
  const result: T[] = []
  for (let i = 0; i < length; i++) {
    const item = Object.getOwnPropertyDescriptor(input, i)
    if (!item?.enumerable || !Object.hasOwn(item, 'value')) throw new TypeError('Expected own data element')
    result.push(item.value)
  }
  return result
}
