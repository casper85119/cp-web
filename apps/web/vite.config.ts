import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const pr = process.env.CP_PR ?? '0'
const sha = process.env.CP_SHA
if (!/^(0|[1-9]\d{0,9})$/.test(pr) || (pr !== '0' && !sha) ||
    (sha !== undefined && !/^[0-9a-f]{40}$/.test(sha))) {
  throw new Error('Invalid Pages identity')
}

export default defineConfig({
  devtools: { apply: 'serve' },
  plugins: [react(), {
    name: 'pages-version',
    generateBundle() {
      if (sha) this.emitFile({
        type: 'asset', fileName: 'version.json', source: JSON.stringify({ pr, sha }),
      })
    },
  }],
  define: {
    'import.meta.env.CP_PREVIEW': JSON.stringify(pr === '0' ? null : { pr, sha }),
  },
  base: pr === '0' ? '/cp-web' : `/cp-web/previews/pr-${pr}/`,
})
