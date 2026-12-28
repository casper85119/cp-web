import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { build } from 'vite'
import { expect, test } from 'vitest'

test('workspace dependencies point downwards', () => {
  const dependencies = (name: string) =>
    JSON.parse(readFileSync('packages/' + name + '/package.json', 'utf8')).dependencies
  expect(dependencies('shared')).toEqual({ 'decimal.js': '10.6.0' })
  expect(dependencies('domain-model')).toEqual({ '@cp-web/shared': '0.1.0' })
})

test('Node 24 and Vite resolve the public TypeScript entries without aliases', async () => {
  const code = "import { result } from './tests/consumer.mts'; console.log(result)"
  expect(execFileSync(process.execPath, ['--input-type=module', '-e', code], {
    encoding: 'utf8',
  }).trim()).toBe('25.4')
  await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, lib: { entry: 'tests/consumer.mts', formats: ['es'] } },
  })
})
