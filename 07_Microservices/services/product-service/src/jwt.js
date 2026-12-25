import { createHmac, timingSafeEqual } from 'node:crypto';

export class JwtError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest();

export function signToken(claims, secret, { expiresInSec = 3600, now = Date.now } = {}) {
  const iat = Math.floor(now() / 1000);
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ ...claims, iat, exp: iat + expiresInSec })}`;
  return `${body}.${sign(body, secret).toString('base64url')}`;
}

export function verifyToken(token, secret, { now = Date.now } = {}) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3) throw new JwtError('Malformed token', 'MALFORMED');

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  } catch {
    throw new JwtError('Malformed token', 'MALFORMED');
  }

  // Only accept the algorithm WE use. Trusting the header lets attackers pick "none" or a weaker one.
  if (header.alg !== 'HS256') throw new JwtError('Unsupported algorithm', 'BAD_ALG');

  const expected = sign(`${parts[0]}.${parts[1]}`, secret);
  const given = Buffer.from(parts[2], 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new JwtError('Invalid signature', 'BAD_SIGNATURE');

  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(now() / 1000)) throw new JwtError('Token expired', 'EXPIRED');
  return payload;
}
