import { app } from './app';
import { createServer } from 'node:http';
import { realtime } from './realtime/socket';
import { startWorker } from './blockchain/anchorWorker';
const server = createServer(app);
realtime(server);
startWorker();
server.listen(Number(process.env.PORT ?? 4000), '127.0.0.1');
