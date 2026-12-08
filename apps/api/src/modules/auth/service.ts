import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'node:crypto';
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
    const user = await db.user.findFirst({
      where: { OR: [{ email: identifier }, { phone: identifier }] },
    });
    const match = await argon2.verify(
      user?.passwordHash ?? (await fallback),
      password,
    );
    if (!match || !user?.isActive) throw unauthorized();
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
