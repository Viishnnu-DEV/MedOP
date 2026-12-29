import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { ZodError, z } from 'zod';
import { Prisma } from '@prisma/client';
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
const empty = z.object({}).strict();
export const validate =
  (
    body: ZodTypeAny = empty,
    params: ZodTypeAny = empty,
    query: ZodTypeAny = empty,
  ): RequestHandler =>
  (req, res, next) => {
    res.locals.input = {
      body: body.parse(req.body ?? {}),
      params: params.parse(req.params),
      query: query.parse(req.query),
    };
    next();
  };
export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.too.large') {
    res
      .status(413)
      .json({
        error: {
          code: 'TOO_LARGE',
          message: 'Upload exceeds the allowed size.',
        },
      });
    return;
  }
  const safe =
    err instanceof HttpError
      ? err
      : err instanceof ZodError || err?.type === 'entity.parse.failed'
        ? new HttpError(400, 'INVALID_INPUT', 'Invalid request.')
        : err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === 'P2002'
          ? new HttpError(
              409,
              'CONFLICT',
              'Request conflicts with an existing record.',
            )
          : new HttpError(500, 'INTERNAL', 'Request could not be completed.');
  res
    .status(safe.status)
    .json({ error: { code: safe.code, message: safe.message } });
};
