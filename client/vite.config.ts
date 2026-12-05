import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  server: { fs: { allow: ['.', '../skywindow-map/data', '../skywindow-map/skywindow_data', '../shared'] } },
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    css: false,
    testTimeout: 30000, // CI build machines (Cloudflare) run up to ~40x slower than a laptop
    env: { VITE_API_URL: 'http://localhost:3001/api', VITE_USE_MOCKS: 'true' },
  },
})
