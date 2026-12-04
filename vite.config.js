import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  // The browser app lives in client/; it also imports the game rules from shared/.
  root: resolve(rootDir, 'client'),
  build: {
    outDir: resolve(rootDir, 'dist'),
    emptyOutDir: true,
  },
  server: {
    fs: { allow: [rootDir] },
  },
  optimizeDeps: {
    noDiscovery: true,
    include: ['react', 'react-dom/client'],
  },
});
