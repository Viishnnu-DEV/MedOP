import { app } from './app';
import { createServer } from 'node:http';
import { realtime } from './realtime/socket';
import { startWorker } from './blockchain/anchorWorker';
import { purgeDrafts } from './modules/one/kiosk';
const clean = () =>
  void purgeDrafts().catch(() => console.error('Draft cleanup failed'));
clean();
setInterval(clean, 60000).unref();
const server = createServer(app);
realtime(server);
startWorker();
server.listen(
  Number(process.env.PORT ?? 4000),
  process.env.HOST ?? (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'),
);
