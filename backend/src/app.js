import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import authRoutes from './routes/auth.js';
import groupRoutes from './routes/groups.js';
import adminRoutes from './routes/admin.js';
import { geoBlock } from './middleware/geoBlock.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  // Trust Caddy → nginx → backend proxy chain (required for express-rate-limit + req.ip)
  app.set('trust proxy', 1);

  app.use(cors({ origin: env.frontendUrl, credentials: true }));
  app.use(express.json());
  app.use(geoBlock);

  app.get('/health', (req, res) => res.json({ status: 'ok', env: env.nodeEnv }));

  app.use('/auth', authRoutes);
  app.use('/groups', groupRoutes);
  app.use('/admin', adminRoutes);

  // 404
  app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }));

  app.use(errorHandler);
  return app;
}
