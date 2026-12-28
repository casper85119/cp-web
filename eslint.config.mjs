import js from '@eslint/js'
import ts from 'typescript-eslint'
import { defineConfig } from 'eslint/config'

export default defineConfig([
  { files: ['**/*.{ts,mts}'], extends: [js.configs.recommended, ts.configs.recommended] },
  ...['shared', 'domain-model'].map(name => ({
    files: [`packages/${name}/src/**/*.ts`],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ regex: name === 'shared'
          ? '^(?!decimal\\.js$|\\./)'
          : '^(?!@cp-web/shared$|\\./)' }],
      }],
    },
  })),
])
