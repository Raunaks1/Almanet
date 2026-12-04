import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  // Only the FREELLMAPI_* variables are read, and only inside the dev
  // server. `loadEnv` keeps them out of `import.meta.env`, so the key is
  // never inlined into the production bundle.
  const env = loadEnv(mode, process.cwd(), 'FREELLMAPI_')
  const llmTarget = env.FREELLMAPI_URL || 'http://127.0.0.1:31415'
  const llmKey = env.FREELLMAPI_KEY || ''

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    base: process.env.NODE_ENV === 'production' ? '/Almanet/' : '/',
    server: {
      // Dev-only bridge to the local FreeLLMAPI router. `/llm/*` is rewritten
      // to the router's `/v1/*` surface and the unified key is attached
      // server-side, so the browser never sees it. `server.proxy` does not
      // exist in a production build.
      proxy: {
        '/llm': {
          target: llmTarget,
          changeOrigin: true,
          rewrite: (requestPath) => requestPath.replace(/^\/llm/, '/v1'),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              if (llmKey) proxyReq.setHeader('Authorization', `Bearer ${llmKey}`)
            })
          },
        },
      },
    },
  }
})
