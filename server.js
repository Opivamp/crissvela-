import { getConfig } from './src/config.js';
import { createDatabase } from './src/db.js';
import { createApp } from './src/app.js';

const config = getConfig();
const db = createDatabase(config.dbPath);
const server = createApp({ db, config });

server.listen(config.port, () => {
  console.log(`CrissVela server listening on http://localhost:${config.port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
