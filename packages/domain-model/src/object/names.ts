function validateText(value: unknown, label: string) {
  if (typeof value !== 'string' || !value.length || /^\s|\s$|\p{Cc}/u.test(value)) {
    throw new TypeError('Invalid ' + label)
  }
}

export function validateObjectName(value: unknown): void {
  validateText(value, 'object name')
}

export function validatePinNumber(value: unknown): void {
  if (typeof value !== 'string' || /[^!-~]/.test(value)) {
    throw new TypeError('Invalid Pin Number. Use English letters, digits or ASCII punctuation without whitespace, or leave it empty.')
  }
}

export function nextName(prefix: string, existingNames: readonly string[]): string {
  if (!Array.isArray(existingNames)) throw new TypeError('Expected an array of object names')
  const used = new Set<string>()
  for (let i = 0; i < existingNames.length; i++) {
    const name = existingNames[i]
    validateObjectName(name)
    used.add(name)
  }
  let sequence = 1
  while (used.has(prefix + sequence)) sequence++
  return prefix + sequence
}
