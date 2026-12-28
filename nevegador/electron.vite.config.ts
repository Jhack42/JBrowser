import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const rendererPort = Number(process.env.JBROWSER_VITE_PORT || 5173)

export default defineConfig({
  main: {},
  preload: {
    build: {
      externalizeDeps: { exclude: ['@ghostery/adblocker-content'] },
      isolatedEntries: true,
      rollupOptions: {
        input: {
          index: resolve('src/preload/index.ts'),
          adblocker: resolve('src/preload/adblocker.ts'),
          internal: resolve('src/preload/internal.ts')
        }
      }
    }
  },
  renderer: {
    server: {
      port: Number.isInteger(rendererPort) && rendererPort > 0 ? rendererPort : 5173,
      strictPort: false,
      hmr: { protocol: 'ws', host: '127.0.0.1', port: rendererPort }
    },
    optimizeDeps: {
      include: ['react', 'react-dom/client', '@xyflow/react'],
      force: true
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
          history: resolve('src/renderer/history.html'),
          home: resolve('src/renderer/home.html'),
          settings: resolve('src/renderer/settings.html')
        }
      }
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [react(), tailwindcss()]
  }
})
