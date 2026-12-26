import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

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
      port: 5173,
      strictPort: true,
      hmr: { protocol: 'ws', host: 'localhost', clientPort: 5173 }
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
          home: resolve('src/renderer/home.html')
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
