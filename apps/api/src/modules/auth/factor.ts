import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import { env } from '../../config';
import { db } from '../../db';
import { HttpError } from '../../middleware/http';
const key = createHmac('sha256', env.JWT_REFRESH_SECRET)
  .update('MediChain OP TOTP v1')
  .digest();
export function provision() {
  const secret = new Secret({ size: 20 }).base32;
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret), cipher.final()]);
  return {
    secret,
    stored: Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
      'base64',
    ),
  };
}
export async function checkFactor(
  id: string,
  stored: string,
  code: string,
  activate = false,
) {
  const payload = Buffer.from(stored, 'base64');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key,
    payload.subarray(0, 12),
  );
  decipher.setAuthTag(payload.subarray(12, 28));
  const secret = Buffer.concat([
    decipher.update(payload.subarray(28)),
    decipher.final(),
  ]).toString();
  const now = Date.now(),
    offset = new TOTP({ secret }).validate({
      token: code,
      timestamp: now,
      window: 1,
    });
  const denied = () =>
    new HttpError(
      401,
      'INVALID_FACTOR',
      'Check the authenticator code and try again.',
    );
  if (offset === null) throw denied();
  const step = Math.floor(now / 30000) + offset;
  await db.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: {
        id,
        totp: stored,
        totpActive: !activate,
        totpStep: { lt: step },
      },
      data: { totpActive: true, totpStep: step },
    });
    if (!updated.count) throw denied();
    if (activate) {
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.adminAuditLog.create({
        data: {
          action: 'TOTP_ENABLED',
          targetId: id,
          actorId: id,
          targetType: 'account',
        },
      });
    }
  });
}
