import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { handleApiRequest } from './server/apiHandler';
import type { ApiRequestContext } from './server/types';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.disable('x-powered-by');

// Read raw body for /api/* routes (supports both JSON and binary video uploads up to 26MB)
app.use(
  '/api',
  express.raw({
    type: '*/*',
    limit: '26mb',
  }),
);

// Dispatch all /api/* requests through the shared serverless-compatible handler
app.all('/api/*', async (req, res) => {
  const headers: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    headers[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : v;
  }

  const query: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.query)) {
    query[k] = typeof v === 'string' ? v : Array.isArray(v) ? String(v[0] ?? '') : undefined;
  }

  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0]!.trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]!
    .trim();
  const rawIp = String(req.headers['x-forwarded-for'] || req.ip || '127.0.0.1')
    .split(',')[0]!
    .trim();

  const ctx: ApiRequestContext = {
    method: req.method.toUpperCase(),
    path: req.path,
    query,
    headers,
    rawBody: Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0),
    clientIp: rawIp,
    isSecure: proto === 'https',
    host,
  };

  const result = await handleApiRequest(ctx);
  if (result.headers) {
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
  }
  if (result.setCookies && result.setCookies.length > 0) {
    res.setHeader('Set-Cookie', result.setCookies);
  }
  res.status(result.status).send(result.body);
});

async function startServer() {
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1h', index: false }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Application build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mighty Product server running on http://localhost:${PORT}`);
  });
}

void startServer();
