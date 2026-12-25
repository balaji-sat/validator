import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createApiApp } from './server/app.ts';

const app = createApiApp();
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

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
