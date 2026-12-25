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

// Basic security headers (no X-Frame-Options so iframe preview works properly)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Safe JSON body size limit to accommodate 2 MB CSV base64 uploads
app.use(express.json({ limit: '4mb' }));

// Mount versioned REST API
app.use('/api/v1', apiRouter);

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
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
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
