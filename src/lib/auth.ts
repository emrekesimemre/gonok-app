import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
export const COOKIE = 'gonok_session';
export const MAX_AGE = 90 * 24 * 60 * 60;
export function checkPassword(password:string) {
  if (!process.env.ADMIN_PASSWORD) return false;
  const digest = (s:string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(password), digest(process.env.ADMIN_PASSWORD));
}
export function createSession() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET en az 32 karakter olmalı.');
  const expires = String(Math.floor(Date.now()/1000) + MAX_AGE);
  return `${expires}.${createHmac('sha256',secret).update(expires).digest('hex')}`;
}
export function verifySession(token:string|undefined) {
  const secret=process.env.SESSION_SECRET;
  if (!secret || secret.length < 32 || !token) return false;
  const [expires, signature, extra] = token.split('.');
  if (extra || !/^\d+$/.test(expires || '') || Number(expires) <= Date.now()/1000 || !/^[0-9a-f]{64}$/.test(signature || '')) return false;
  return timingSafeEqual(createHmac('sha256',secret).update(expires).digest(), Buffer.from(signature,'hex'));
}
