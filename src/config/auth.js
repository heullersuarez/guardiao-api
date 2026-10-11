import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const tokenSecret = process.env.AUTH_TOKEN_SECRET;
if (!tokenSecret || tokenSecret.length < 32) {
  throw new Error('AUTH_TOKEN_SECRET precisa ter pelo menos 32 caracteres.');
}

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

export function issueToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = encode({ sub: user.id, email: user.email, iat: now, exp: now + 60 * 60 * 24 * 30 });
  const content = `${encode({ alg: 'HS256', typ: 'JWT' })}.${payload}`;
  const signature = createHmac('sha256', tokenSecret).update(content).digest('base64url');
  return `${content}.${signature}`;
}

export function verifyToken(token) {
  const [header, payload, signature] = token.split('.');
  if (!header || !payload || !signature) return null;
  const expected = createHmac('sha256', tokenSecret).update(`${header}.${payload}`).digest();
  let actual;
  try { actual = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return claims.exp > Math.floor(Date.now() / 1000) ? claims : null;
  } catch { return null; }
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = Buffer.from(await scrypt(password, salt, expected.length));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function hashResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function createResetToken() {
  return randomBytes(32).toString('base64url');
}
