import { app } from './app';
import { createServer } from 'node:http';
import { realtime } from './realtime/socket';
const server=createServer(app);
realtime(server);
server.listen(4000,'127.0.0.1');
