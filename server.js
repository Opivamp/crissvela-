import { getConfig } from './src/config.js';
import { createDatabase } from './src/db.js';
import { createApp, createAppHandler } from './src/app.js';

let cachedHandlerPromise = null;

async function getVercelHandler() {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = (async () => {
      const config = getConfig();
      const db = await createDatabase(config);
      return createAppHandler({ db, config });
    })().catch((err) => {
      cachedHandlerPromise = null;
      throw err;
    });
  }
  return cachedHandlerPromise;
}

export default async function handler(req, res) {
  const appHandler = await getVercelHandler();
  return appHandler(req, res);
}

if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
  const config = getConfig();
  const db = await createDatabase(config);
  const server = createApp({ db, config });

  server.listen(config.port, () => {
    console.log(`CrissVela server listening on http://localhost:${config.port}`);
  });

  function shutdown() {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
