import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { db } from '../../db';
import { env } from '../../config';
import { HttpError } from '../../middleware/http';
export const unauthorized = () =>
  new HttpError(401, 'UNAUTHENTICATED', 'Sign in required.');
const fields = {
  id: true,
  role: true,
  hospitalId: true,
  displayName: true,
} as const;
const digest = (v: string) => createHash('sha256').update(v).digest('hex');
const fallback = argon2.hash(randomUUID(), { type: argon2.argon2id });
export class AuthService {
  async login(identifier: string, password: string) {
    const key = createHmac('sha256', env.JWT_SECRET)
      .update(identifier)
      .digest('hex');
    const blocked = await db.loginBackoff.findUnique({ where: { key } });
    if (blocked && blocked.retryAt > new Date()) throw unauthorized();
    const user = await db.user.findFirst({
      where: { OR: [{ email: identifier }, { phone: identifier }] },
    });
    const match = await argon2.verify(
      user?.passwordHash ?? (await fallback),
      password,
    );
    if (!match || !user?.isActive) {
      await db.$executeRaw`INSERT INTO login_backoff(login_key,failures,retry_at) VALUES(${key},1,now())
        ON CONFLICT(login_key) DO UPDATE SET failures=least(login_backoff.failures+1,12),
        retry_at=now() + CASE WHEN login_backoff.failures>=4 THEN interval '1 second' * power(2,least(login_backoff.failures-4,8)) ELSE interval '0 seconds' END`;
      throw unauthorized();
    }
    await db.loginBackoff.deleteMany({ where: { key } });
    return user.id;
  }
  async register(data: {
    displayName: string;
    email?: string;
    phone?: string;
    password: string;
  }) {
    const { password, ...contact } = data;
    try {
      return (
        await db.user.create({
          data: {
            ...contact,
            passwordHash: await argon2.hash(password, {
              type: argon2.argon2id,
            }),
          },
          select: { id: true },
        })
      ).id;
    } catch {
      throw new HttpError(
        400,
        'REGISTRATION_FAILED',
        'Unable to register with those details.',
      );
    }
  }
  async issue(id: string, old?: string) {
    const refresh = jwt.sign(
      { sub: id, jti: randomUUID() },
      env.JWT_REFRESH_SECRET,
      { expiresIn: '7d', audience: 'refresh' },
    );
    await db.$transaction(async (tx) => {
      if (
        old &&
        (
          await tx.session.deleteMany({
            where: { digest: digest(old), userId: id },
          })
        ).count !== 1
      )
        throw unauthorized();
      await tx.session.create({
        data: {
          digest: digest(refresh),
          userId: id,
          expiresAt: new Date(Date.now() + 604800000),
        },
      });
    });
    return {
      refresh,
      access: jwt.sign({ sub: id, sid: digest(refresh) }, env.JWT_SECRET, {
        expiresIn: '10m',
        audience: 'access',
      }),
    };
  }
  subject(token: unknown, refresh = false) {
    try {
      if (typeof token !== 'string') throw unauthorized();
      const data = jwt.verify(
        token,
        refresh ? env.JWT_REFRESH_SECRET : env.JWT_SECRET,
        { algorithms: ['HS256'], audience: refresh ? 'refresh' : 'access' },
      );
      if (typeof data === 'string' || typeof data.sub !== 'string')
        throw unauthorized();
      return { id: data.sub, sid: refresh ? digest(token) : String(data.sid) };
    } catch {
      throw unauthorized();
    }
  }
  async current(token: unknown, refresh = false) {
    const { id, sid } = this.subject(token, refresh);
    const session = await db.session.findFirst({
      where: {
        digest: sid,
        userId: id,
        expiresAt: { gt: new Date() },
        user: { isActive: true },
      },
      select: { user: { select: fields } },
    });
    if (!session) throw unauthorized();
    return session.user;
  }
}
export const auth = new AuthService();
