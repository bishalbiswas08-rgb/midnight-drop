import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

interface MinimalReq {
  method?: string;
  url?: string;
}

interface MinimalRes {
  setHeader: (name: string, value: string) => void;
  statusCode: number;
  end: (body?: string) => void;
}

function apiPlugin(): Plugin {
  const attachEndpoints = (middlewares: {
    use: (path: string, handler: (req: MinimalReq, res: MinimalRes) => void) => void;
  }) => {
    middlewares.use('/api/time', (req, res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.statusCode = 405;
        res.setHeader('Allow', 'GET, HEAD');
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Method Not Allowed');
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ serverTimeMs: Date.now() }));
    });

    middlewares.use('/api/health', (req, res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.statusCode = 405;
        res.setHeader('Allow', 'GET, HEAD');
        res.end();
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        req.method === 'HEAD'
          ? undefined
          : JSON.stringify({ status: 'ok', serverTimeMs: Date.now() })
      );
    });
  };

  return {
    name: 'midnight-drop-api',
    configureServer(server) {
      attachEndpoints(server.middlewares);
    },
    configurePreviewServer(server) {
      attachEndpoints(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiPlugin()],
  server: {
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          motion: ['framer-motion'],
          wavesurfer: ['wavesurfer.js'],
        },
      },
    },
  },
});
