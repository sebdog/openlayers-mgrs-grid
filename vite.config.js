import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  define: {
    js_cols: 'globalThis.js_cols',
  },
  resolve: {
    alias: {
      '@ngageoint/simple-features-js': fileURLToPath(
        new URL('./node_modules/@ngageoint/simple-features-js/dist/index.js', import.meta.url),
      ),
    },
  },
})
