import js from '@eslint/js'
import ts from 'typescript-eslint'
import { defineConfig } from 'eslint/config'

// Only descend within this package. Reject encoded traversal and backslashes too.
const local = String.raw`\./(?!.*(?:/\.\.(?:/|$)|%|\\))(?!\.\.(?:/|$))`

export default defineConfig([
  { files: ['**/*.{ts,mts}'], extends: [js.configs.recommended, ts.configs.recommended] },
  ...['shared', 'domain-model'].map(name => ({
    files: [`packages/${name}/src/**/*.{ts,mts}`],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ regex: `^(?!(?:${name === 'shared' ? 'decimal\\.js' : '@cp-web/shared'})$|${local})` }],
      }],
      'no-restricted-syntax': ['error', {
        selector: 'ImportExpression, TSImportType',
        message: 'Use static imports from the public package entry or local modules.',
      }],
    },
  })),
])
