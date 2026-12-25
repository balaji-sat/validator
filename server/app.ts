import 'dotenv/config';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { initDatabase } from './db.ts';
import { apiRouter } from './routes/api.ts';

function buildAllowedOrigins(): Set<string> {
  const isProduction = process.env.NODE_ENV === 'production';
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

  // Allow same-project Vercel deployment and production domains automatically
  const vercelUrl = (process.env.VERCEL_URL ?? '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (vercelUrl) {
    origins.add(`https://${vercelUrl}`);
  }
  const vercelProdUrl = (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? '')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');
  if (vercelProdUrl) {
    origins.add(`https://${vercelProdUrl}`);
  }

  if (!isProduction) {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }

  return origins;
}

let dbInitialized = false;

export function createApiApp(): Express {
  if (!dbInitialized) {
    initDatabase();
    dbInitialized = true;
  }

  const app = express();
  const allowedOrigins = buildAllowedOrigins();

  // Trust reverse proxy headers cleanly for rate limiting IP resolution
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Basic security headers (no X-Frame-Options so iframe previews work properly)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict CORS allowlist scoped to /api routes (no wildcard "*")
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

  // Lightweight health check endpoint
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
  app.use(
    (
      err: Error & { status?: number; type?: string },
      req: Request,
      res: Response,
      next: NextFunction
    ) => {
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
    }
  );

  return app;
}
