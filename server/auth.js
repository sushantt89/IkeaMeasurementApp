import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { env, isProd } from './config.js';
import { User } from './models.js';
import { parse, unauthorized, forbidden, badRequest } from './http.js';

export const COOKIE_NAME = 'rm_token';

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE ? /^(1|true)$/i.test(env.COOKIE_SECURE) : isProd,
    sameSite: 'lax',
    maxAge: env.JWT_EXPIRES_DAYS * 86400 * 1000,
    path: '/',
  };
}
const signToken = (user) => jwt.sign({ sub: String(user._id), v: user.tokenVersion || 0 }, env.JWT_SECRET, { expiresIn: `${env.JWT_EXPIRES_DAYS}d` });
export const hashPassword = (p) => bcrypt.hash(p, 12);
export const zEmail = z.string().trim().toLowerCase().email('Enter a valid email').max(200);
export const zPassword = z.string().min(8, 'Password must be at least 8 characters').max(200);

/** The signed-in user ({ id, role }), or null. Checks the token, that it hasn't been revoked, and that the account is on. */
export async function currentUser(req) {
  if (req._user !== undefined) return req._user;
  req._user = null;
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const p = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(p.sub).select('tokenVersion role active mustChangePassword').lean();
    if (!user || user.active === false || (user.tokenVersion || 0) !== p.v) return null;
    req._user = { id: String(user._id), role: user.role || 'user', mustChangePassword: !!user.mustChangePassword };
  } catch { /* bad or expired token */ }
  return req._user;
}

/** API routes: 401 unless signed in. */
export async function requireAuth(req, _res, next) {
  const u = await currentUser(req);
  if (!u) return next(unauthorized());
  if (u.mustChangePassword) return next(forbidden('Choose your new password first'));
  req.userId = u.id; req.role = u.role;
  next();
}
/** Admin API routes: 403 unless signed in as an admin. */
export async function requireAdmin(req, _res, next) {
  const u = await currentUser(req);
  if (!u) return next(unauthorized());
  if (u.role !== 'admin') return next(forbidden('Only admins can do this'));
  if (u.mustChangePassword) return next(forbidden('Choose your new password first'));
  req.userId = u.id; req.role = u.role;
  next();
}

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts. Wait a few minutes, then try again.' } });

r.post('/login', limiter, async (req, res) => {
  const body = parse(z.object({ email: zEmail, password: z.string().min(1).max(200) }), req.body);
  const user = await User.findOne({ email: body.email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) throw unauthorized('That email and password don’t match an account');
  if (user.active === false) throw forbidden('This account is turned off. Ask your admin to turn it back on.');
  user.lastLoginAt = new Date();
  await user.save();
  res.cookie(COOKIE_NAME, signToken(user), cookieOptions());
  res.json({ user: { id: String(user._id), name: user.name, email: user.email, role: user.role, mustChangePassword: !!user.mustChangePassword } });
});

r.post('/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

r.get('/me', async (req, res) => {
  const u = await currentUser(req);
  if (!u) throw unauthorized();
  const user = await User.findById(u.id).lean();
  res.json({ user: { id: u.id, name: user.name, email: user.email, role: user.role || 'user', mustChangePassword: !!user.mustChangePassword } });
});

/** Change your own password (signs out every other device).
 *  Right after an admin set the password, the current one isn't asked again: they've just signed in with it. */
r.post('/password', limiter, async (req, res) => {
  const u = await currentUser(req);
  if (!u) throw unauthorized();
  const body = parse(z.object({ current: z.string().max(200).optional(), password: zPassword }), req.body);
  const user = await User.findById(u.id).select('+passwordHash');
  if (!user.mustChangePassword) {
    if (!body.current) throw badRequest('Enter your current password');
    if (!(await bcrypt.compare(body.current, user.passwordHash))) throw badRequest('Your current password is wrong');
  }
  if (await bcrypt.compare(body.password, user.passwordHash)) throw badRequest('Choose a password that’s different from the one you have now');
  user.passwordHash = await hashPassword(body.password);
  user.mustChangePassword = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  res.cookie(COOKIE_NAME, signToken(user), cookieOptions());
  res.json({ ok: true });
});

export function clearSession(res) {
  res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined });
}

/** First start: if there are no accounts yet and ADMIN_EMAIL / ADMIN_PASSWORD are set, make that admin account. */
export async function ensureFirstAdmin() {
  if ((await User.estimatedDocumentCount()) > 0) return;
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase(), password = process.env.ADMIN_PASSWORD || '';
  if (!email || !password) {
    console.warn('No accounts yet. Set ADMIN_EMAIL and ADMIN_PASSWORD and restart, or run: npm run create-admin -- you@example.com "password"');
    return;
  }
  if (password.length < 8) { console.warn('ADMIN_PASSWORD must be at least 8 characters — no admin created'); return; }
  await User.create({ name: process.env.ADMIN_NAME || '', email, passwordHash: await hashPassword(password), role: 'admin' });
  console.log(`Created admin account ${email}`);
}

export default r;
