import { createHash, randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
export const reference = () => randomBytes(32).toString('base64url');
export const qrHash = (raw: string) =>
  createHash('sha256').update(raw).digest('hex');
export const qrUrl = (raw: string) =>
  new URL(`/v/${raw}`, process.env.QR_BASE_URL).href;
export const qrCard = async (raw: string) => ({
  reference: raw,
  qrImage: await QRCode.toDataURL(qrUrl(raw)),
});
