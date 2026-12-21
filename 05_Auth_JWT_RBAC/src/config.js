const isProd = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test';

function secret(name, devDefault) {
  const value = process.env[name];
  if (value) return value;
  if (isProd) throw new Error(`${name} must be set in production`);
  if (!isTest) console.warn(`[config] ${name} is not set: using an insecure development default`);
  return devDefault;
}

export const config = {
  port: Number(process.env.PORT) || 3000,
  isProd,
  accessSecret: secret('JWT_ACCESS_SECRET', 'dev-access-secret-change-me'),
  refreshSecret: secret('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me'),
  accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7,
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || (isTest ? 4 : 10),
  dataFile: process.env.DATA_FILE || './data/users.json',
};
