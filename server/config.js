// Runtime configuration from environment variables. A local .env file is loaded if present (see .env.example).
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const rootDir = fileURLToPath(new URL('..', import.meta.url));

try {
  process.loadEnvFile(resolve(rootDir, '.env'));
} catch {
  // The .env file is optional; variables already set in the environment take precedence anyway.
}

export const config = {
  dev: process.argv.includes('--dev'),
  port: Number(process.env.PORT || 5173),
  host: process.env.HOST || '0.0.0.0',
  stateFile: resolve(rootDir, process.env.STATE_FILE || 'data/rooms.json'),
  distDir: resolve(rootDir, 'dist'),
  viteConfig: resolve(rootDir, 'vite.config.js'),
};
