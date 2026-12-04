// HTTP server: serves the built client from dist/ in production, or runs Vite as middleware with --dev.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
};

export async function createHttpServer({ dev, distDir, viteConfig }) {
  let vite;
  const server = createServer(async (req, res) => {
    if (vite) return vite.middlewares(req, res);
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = resolve(distDir, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!file.startsWith(distDir + sep)) return res.writeHead(404).end();
      const data = await readFile(file);
      const headers = { 'Content-Type': mime[extname(file)] || 'application/octet-stream' };
      if (pathname.startsWith('/assets/')) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
      res.writeHead(200, headers).end(data);
    } catch {
      res.writeHead(404).end('File not found. Run npm run build first.');
    }
  });
  if (dev) {
    const { createServer: createVite } = await import('vite');
    vite = await createVite({ configFile: viteConfig, server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
  }
  return { server, dev: !!vite };
}
