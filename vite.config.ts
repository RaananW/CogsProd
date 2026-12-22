import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Paths without a leading slash, so the built app also works in a folder, as on GitHub Pages.
  base: './',
  server: { port: 5188 },
})
