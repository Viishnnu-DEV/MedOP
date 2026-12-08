import type { RequestHandler } from 'express';
import type { Role } from '@medichain/shared';
import { auth } from '../modules/auth/service';
import { HttpError } from './http';
export const authenticated: RequestHandler = async (req, res, next) => {
  res.locals.user = await auth.current(req.cookies.access);
  next();
};
export const roles =
  (...allowed: Role[]): RequestHandler =>
  (_req, res, next) => {
    if (!allowed.includes(res.locals.user.role))
      throw new HttpError(403, 'FORBIDDEN', 'Permission denied.');
    next();
  };
