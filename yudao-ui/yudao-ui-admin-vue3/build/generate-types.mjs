import { readdir } from 'node:fs/promises'
import { createServer } from 'vite'

// Use the development plugins without opening a port or starting dependency discovery.
const server = await createServer({
  mode: 'dev',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] }
})
try {
  const files = await readdir('src', { recursive: true })
  for (const file of files.filter((file) => file.endsWith('.vue')).sort()) {
    await server.transformRequest(`/src/${file.replaceAll('\\', '/')}`)
  }
} finally {
  await server.close()
}
