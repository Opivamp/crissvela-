import { getConfig } from '../src/config.js';
import { createDatabase } from '../src/db.js';
import { createAppHandler } from '../src/app.js';

let cachedHandlerPromise = null;
let cachedDb = null;

async function getHandler() {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = (async () => {
      const config = getConfig();
      cachedDb = await createDatabase(config);
      return createAppHandler({ db: cachedDb, config });
    })().catch((err) => {
      cachedHandlerPromise = null;
      cachedDb = null;
      throw err;
    });
  }
  return cachedHandlerPromise;
}

export async function __closeForTest() {
  if (cachedDb) {
    await cachedDb.close();
    cachedDb = null;
  }
  cachedHandlerPromise = null;
}

export default async function handler(req, res) {
  const appHandler = await getHandler();
  return appHandler(req, res);
}
