import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // One port per app: apps/partners uses 3001.
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
  resolve: { tsconfigPaths: true },
  // The workspace packages export TypeScript source, so the server build must compile them.
  ssr: { noExternal: [/^@laffa\//] },
  plugins: [tailwindcss(), tanstackStart(), viteReact()],
})
