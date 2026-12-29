import { ESLint } from 'eslint'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { build } from 'vite'
import { expect, test } from 'vitest'

test('workspace dependencies point downwards', () => {
  const dependencies = (name: string) =>
    JSON.parse(readFileSync('packages/' + name + '/package.json', 'utf8')).dependencies
  expect(dependencies('application-core')).toEqual({
    '@cp-web/shared': '0.1.0', '@cp-web/domain-model': '0.1.0', '@cp-web/geometry-core': '0.1.0',
  })
  expect(dependencies('geometry-core')).toEqual({
    '@cp-web/shared': '0.1.0', '@cp-web/domain-model': '0.1.0',
  })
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

test('core import rules reject traversal, deep imports and dynamic loading', async () => {
  const eslint = new ESLint()
  for (const name of ['shared', 'domain-model', 'geometry-core', 'application-core']) {
    const allowed = name === 'shared' ? 'decimal.js' : '@cp-web/shared'
    const forbidden = name === 'shared' ? '@cp-web/domain-model' : 'decimal.js'
    const cases = [
      "import '@cp-web/application-core'", "import '@cp-web/application-core/src/index.ts'",
      "import '@cp-web/geometry-core/src/placement.ts'",
      ...(['application-core', 'geometry-core'].includes(name) ? [] : ["import '@cp-web/geometry-core'"]),
      "import '@cp-web/domain-model/src/index.ts'", "import '../../apps/web'",
      "import 'three'", "import 'pixi.js'", "import './%2e%2e/shared'",
      "import './../../../apps/web/src/main.tsx'", "export * from './a/../../shared/src'",
      "import '@cp-web/shared/src/index.ts'", "import 'react'", "import '@cp-web/renderer'",
      "void import('react')", "void import(path)", "require('react')", "import '" + forbidden + "'",
    ]
    const [result] = await eslint.lintText([
      "import './local.ts'", "import '" + allowed + "'", ...cases,
      ...(name === 'application-core' ? ["import '@cp-web/geometry-core'", "import '@cp-web/domain-model'"] : []),
      ...(name === 'geometry-core' ? ["import '@cp-web/domain-model'"] : []),
    ].join('\n'), { filePath: 'packages/' + name + '/src/example.ts' })
    expect(result.messages.map(message => message.line)).toEqual(cases.map((_, i) => i + 3))
  }
})
