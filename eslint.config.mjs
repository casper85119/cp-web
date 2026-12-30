import js from '@eslint/js'
import ts from 'typescript-eslint'
import { defineConfig } from 'eslint/config'

// Only descend within this package. Reject encoded traversal and backslashes too.
const local = String.raw`\./(?!.*(?:/\.\.(?:/|$)|%|\\))(?!\.\.(?:/|$))`

export default defineConfig([
  { files: ['**/*.{ts,mts}'], extends: [js.configs.recommended, ts.configs.recommended] },
  ...Object.entries({
    shared: 'decimal\\.js',
    'domain-model': '@cp-web/shared',
    'geometry-core': '@cp-web/(?:shared|domain-model)',
    'application-core': '@cp-web/(?:shared|domain-model|geometry-core)',
    'renderer-2d': '(?:@cp-web/(?:shared|domain-model|geometry-core)|pixi[.]js)',
  }).map(([name, allowed]) => ({
    files: [`packages/${name}/src/**/*.{ts,mts}`],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ regex: `^(?!(?:${allowed})$|${local})` }],
      }],
      'no-restricted-syntax': ['error', {
        selector: 'ImportExpression, TSImportType',
        message: 'Use static imports from the public package entry or local modules.',
      }],
    },
  })),
])
