import { expect, test } from 'vitest'

test('runs TypeScript in Node.js without a DOM', () => {
  const runtime: string = process.release.name
  expect(runtime).toBe('node')
  expect(globalThis).not.toHaveProperty('document')
})
