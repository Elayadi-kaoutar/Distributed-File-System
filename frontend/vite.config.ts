import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { createDfsProxy } from './server/proxy.mjs';

/** Mounts the DFS proxy (same code as production) on the Vite dev/preview server. */
function dfsProxy(env: Record<string, string>): Plugin {
  const middleware = createDfsProxy({
    namingHost: env.DFS_NAMING_HOST,
    namingPort: env.DFS_NAMING_PORT,
    storageHosts: env.DFS_STORAGE_HOSTS,
  });
  return {
    name: 'dfs-proxy',
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'DFS_');
  return {
    plugins: [react(), dfsProxy(env)],
    resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
    server: { port: 9000, host: true },
    preview: { port: 9000, host: true },
  };
});
