import { createApp } from './app.js';
import { env } from './config/env.js';
import { initDb } from './utils/dbInit.js';

const app = createApp();

initDb()
  .then(() => {
    app.listen(env.port, () => {
      console.log(`Backend listening on http://localhost:${env.port} (env=${env.nodeEnv})`);
    });
  })
  .catch((e) => {
    console.error('Failed to init DB', e);
    process.exit(1);
  });
