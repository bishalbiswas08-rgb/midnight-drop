import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function timeSyncPlugin(): Plugin {
  const attachTimeEndpoint = (middlewares: {
    use: (
      path: string,
      handler: (
        req: unknown,
        res: {
          setHeader: (name: string, value: string) => void;
          statusCode: number;
          end: (body: string) => void;
        }
      ) => void
    ) => void;
  }) => {
    middlewares.use('/api/time', (_req, res) => {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.end(JSON.stringify({ serverTimeMs: Date.now() }));
    });
  };

  return {
    name: 'midnight-drop-time-sync',
    configureServer(server) {
      attachTimeEndpoint(server.middlewares);
    },
    configurePreviewServer(server) {
      attachTimeEndpoint(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), timeSyncPlugin()],
  server: {
    port: 5173,
  },
});
