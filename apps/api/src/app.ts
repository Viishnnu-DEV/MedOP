import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config';
import { errorHandler, HttpError } from './middleware/http';
import { authRouter } from './modules/auth/router';
import { wallet } from './modules/auth/wallet';
import { directory } from './modules/hospitals/router';
import { tokens } from './modules/tokens/router';
import { queue } from './modules/queue/router';
import { auditRouter } from './modules/audit/router';
import { validate } from './middleware/http';
import { db } from './db';
import { chainClient } from './blockchain/chainClient';
import { admin } from './modules/admin/router';
import { extensions } from './modules/queue/extensions';
import { consentRouter } from './modules/consent/router';
import { intakeRouter } from './modules/intake/router';
import { visitRouter } from './modules/visits/router';
import { exchangeRouter } from './modules/visits/exchange';
import { documentRouter } from './modules/documents/router';
import { simpleRouter } from './modules/intake/simple';
import { kiosk } from './modules/one/kiosk';
import { doctor } from './modules/one/doctor';
import { speech } from './modules/one/speech';
export const app = express();
app.disable('x-powered-by');
app.use(
  helmet(),
  cors({ origin: env.CORS_ORIGIN, credentials: true }),
  (req, res, next) =>
    express.json({
      limit: req.path === '/api/one/speech/hear' ? '512kb' : '16kb',
    })(req, res, next),
  cookieParser(),
);
app.use((req, _res, next) => {
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
    (req.get('X-MediChain-Request') !== '1' ||
      (req.get('Origin') && req.get('Origin') !== env.CORS_ORIGIN))
  )
    throw new HttpError(403, 'REQUEST_DENIED', 'Request denied.');
  next();
});
app.use('/api/auth', authRouter);
app.use('/api/one', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api/one/speech', speech);
app.use('/api/one/kiosk', kiosk);
app.use('/api/one/doctor', doctor);
app.use('/api/wallet', wallet);
app.use('/api/consents', consentRouter);
app.use('/api/intake', intakeRouter);
app.use('/api/simple', simpleRouter);
app.use('/api/visits', visitRouter);
app.use('/api/exchange', exchangeRouter);
app.use('/api/documents', documentRouter);
app.use('/api', extensions);
app.use('/api', directory);
app.use('/api', tokens);
app.use('/api', queue);
app.use('/api', auditRouter);
app.get('/api/health', validate(), async (_req, res) => {
  const [database, chain] = await Promise.allSettled([
    db.$queryRaw`SELECT 1`,
    chainClient().read('0x' + '0'.repeat(64)),
  ]);
  res.status(database.status === 'fulfilled' ? 200 : 503).json({
    live: true,
    database: database.status === 'fulfilled' ? 'up' : 'down',
    chain: chain.status === 'fulfilled' ? 'up' : 'down',
  });
});
app.use('/api/admin', admin);
app.use((_req, _res, next) =>
  next(new HttpError(404, 'NOT_FOUND', 'Not found.')),
);
app.use(errorHandler);
