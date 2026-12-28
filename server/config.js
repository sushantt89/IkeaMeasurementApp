/** Settings from environment variables (see .env.example). */
const bool = (v, d) => (v == null || v === '' ? d : /^(1|true|yes|on)$/i.test(v));

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 4000),
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/room-measure',
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_EXPIRES_DAYS: Number(process.env.JWT_EXPIRES_DAYS || 60),
  MAX_UPLOAD_MB: Number(process.env.MAX_UPLOAD_MB || 40),
  /** The address people open, used in the sign-in details the admin page copies. */
  APP_URL: (process.env.APP_URL || 'https://measurement.wyeleeassembly.com.au').replace(/\/+$/, ''),
  /** Only for running the production build on plain http (e.g. on your own computer). */
  COOKIE_SECURE: process.env.COOKIE_SECURE,
};
export const isProd = env.NODE_ENV === 'production';

if (!env.JWT_SECRET) {
  if (isProd) throw new Error('JWT_SECRET must be set in production (a long random string)');
  env.JWT_SECRET = 'dev-only-secret-change-me';
  console.warn('JWT_SECRET not set — using a development-only secret');
}
