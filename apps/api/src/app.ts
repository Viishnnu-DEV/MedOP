import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config';
import { errorHandler, HttpError } from './middleware/http';
import { authRouter } from './modules/auth/router';
export const app = express();
app.disable('x-powered-by');
app.use(
  helmet(),
  cors({ origin: env.CORS_ORIGIN, credentials: true }),
  express.json({ limit: '16kb' }),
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
app.use((_req, _res, next) =>
  next(new HttpError(404, 'NOT_FOUND', 'Not found.')),
);
app.use(errorHandler);
