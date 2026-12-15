import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Development + preview use inlined CSS with the canvas cleared between runs.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 4173,
    strictPort: true,
  },
})
