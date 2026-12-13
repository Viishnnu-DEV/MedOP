import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../../config';
import { db } from '../../db';
import { validate } from '../../middleware/http';
import { authenticated } from '../../middleware/auth';
import { auth } from './service';
export const limit = (max: number) =>
  rateLimit({
    windowMs: 60000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Try again later.' } },
  });
const options = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
} as const;
function cookies(res:Response,tokens:{access:string;refresh:string}){
  res.cookie('access', tokens.access, { ...options, maxAge: 600000 });
  res.cookie('refresh', tokens.refresh, { ...options, maxAge: 604800000 });
}
async function session(res: Response, id: string, old?: string) {
  const tokens = await auth.issue(id, old);
  cookies(res,tokens);
  res.json({ user: await auth.current(tokens.access) });
}
export const authRouter = Router();
authRouter.post(
  '/register',
  limit(8),
  validate(
    z
      .object({
        displayName: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(254).toLowerCase().optional(),
        phone: z
          .string()
          .regex(/^\+[1-9]\d{6,14}$/)
          .optional(),
        password: z.string().min(10).max(128),
      })
      .strict()
      .refine((v) => !!(v.email || v.phone)),
  ),
  async (_req, res) => {
    const {user,tokens}=await auth.register(res.locals.input.body);
    cookies(res,tokens);
    res.status(201).json({user});
  },
);
authRouter.post(
  '/login',
  limit(10),
  validate(
    z
      .object({
        identifier: z.string().trim().toLowerCase().min(1).max(254),
        password: z.string().min(1).max(128),
      })
      .strict(),
  ),
  async (_req, res) => {
    const { identifier, password } = res.locals.input.body;
    await session(res, await auth.login(identifier, password));
  },
);
authRouter.get('/me', authenticated, validate(), (_req, res) =>
  res.json({ user: res.locals.user }),
);
authRouter.post('/refresh', validate(), async (req, res) =>
  session(
    res,
    (await auth.current(req.cookies.refresh, true)).id,
    req.cookies.refresh,
  ),
);
authRouter.post('/logout', authenticated, validate(), async (req, res) => {
  await db.session.deleteMany({
    where: { digest: auth.subject(req.cookies.access).sid },
  });
  res
    .clearCookie('access', options)
    .clearCookie('refresh', options)
    .sendStatus(204);
});
