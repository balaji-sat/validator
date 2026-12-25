import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { initDatabase } from './server/db.ts';
import { apiRouter } from './server/routes/api.ts';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Trust reverse proxy headers cleanly for rate limiting IP resolution
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Strict origin allowlist for cross-origin API calls (no wildcard "*")
function buildAllowedOrigins(): Set<string> {
  const origins = new Set<string>(['https://validator-x.onrender.com']);

  const envOrigins = process.env.CORS_ALLOWED_ORIGINS ?? '';
  for (const entry of envOrigins.split(',')) {
    const cleaned = entry.trim().replace(/\/+$/, '');
    if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
      origins.add(cleaned);
    }
  }

  const appUrl = (process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
  if (appUrl.startsWith('http://') || appUrl.startsWith('https://')) {
    origins.add(appUrl);
  }

  if (!isProduction) {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }

  return origins;
}

const allowedOrigins = buildAllowedOrigins();

// Security headers (no X-Frame-Options so iframe preview works properly)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Explicit CORS middleware scoped strictly to /api routes
app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const rawOrigin = req.headers.origin;
  if (typeof rawOrigin === 'string' && rawOrigin.length > 0) {
    const normalizedOrigin = rawOrigin.replace(/\/+$/, '');
    if (allowedOrigins.has(normalizedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Max-Age', '86400');
    } else if (req.method === 'OPTIONS') {
      res.status(403).json({ error: 'Origin is not allowed by CORS policy.' });
      return;
    }
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
});

// Lightweight health check for Render Web Service monitoring
app.get('/healthz', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    service: 'validify-api',
    timestamp: new Date().toISOString(),
  });
});

// Safe JSON body size limit to accommodate 2 MB CSV base64 uploads
app.use(express.json({ limit: '4mb' }));

// Mount versioned REST API
app.use('/api/v1', apiRouter);

// Guard unknown /api/* paths so they return JSON 404 instead of SPA index.html
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Safe JSON syntax error and fallback API error handler
app.use((err: Error & { status?: number; type?: string }, req: Request, res: Response, next: NextFunction) => {
  if (req.path.startsWith('/api/')) {
    if (err.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload exceeds the allowed size limit.' });
      return;
    }
    if (err.status === 400 && err instanceof SyntaxError) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    console.error('Unhandled API error:', err.message);
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
    return;
  }
  next(err);
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API endpoint not found.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      console.warn('Warning: dist/ directory not found. Running in API-only mode.');
      app.get('/', (_req: Request, res: Response) => {
        res.status(200).json({
          service: 'validify-api',
          status: 'ok',
          apiBase: '/api/v1',
        });
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VALIDIFY server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VALIDIFY server:', err);
  process.exit(1);
});
