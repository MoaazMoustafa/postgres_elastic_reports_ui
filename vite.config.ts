import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * The API has no CORS configured (`apps/api/src/main.ts` never calls
 * `app.enableCors()`), so the browser would block a direct call from :5173 to
 * :3000. Proxying instead of enabling CORS keeps the backend repo untouched:
 * every request the browser makes is same-origin against the dev server, which
 * forwards it server-side where the same-origin policy does not apply.
 *
 * This covers `vite dev` only. `vite preview` and any static deployment are a
 * different origin again -- see the CORS section of the README.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET ?? 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
