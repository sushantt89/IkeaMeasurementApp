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

/** The signed-in user's id, or null. Checks the token and that it hasn't been revoked. */
export async function currentUserId(req) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const p = jwt.verify(token, env.JWT_SECRET);
    const user = await User.findById(p.sub).select('tokenVersion').lean();
    if (!user || (user.tokenVersion || 0) !== p.v) return null;
    return String(user._id);
  } catch {
    return null;
  }
}

/** For API routes: 401 unless signed in. */
export async function requireAuth(req, _res, next) {
  const id = await currentUserId(req);
  if (!id) return next(unauthorized());
  req.userId = id;
  next();
}

const signupOpen = async () => env.ALLOW_SIGNUP || (await User.estimatedDocumentCount()) === 0;

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts — try again in a few minutes' } });
const zEmail = z.string().trim().toLowerCase().email('Enter a valid email').max(200);
const zPassword = z.string().min(8, 'Password must be at least 8 characters').max(200);

r.get('/config', async (_req, res) => res.json({ signupOpen: await signupOpen() }));

r.post('/register', limiter, async (req, res) => {
  if (!(await signupOpen())) throw forbidden('New accounts are turned off on this server');
  const body = parse(z.object({ name: z.string().trim().max(120).optional().default(''), email: zEmail, password: zPassword }), req.body);
  if (await User.exists({ email: body.email })) throw badRequest('An account with that email already exists');
  const user = await User.create({ name: body.name, email: body.email, passwordHash: await bcrypt.hash(body.password, 12) });
  res.cookie(COOKIE_NAME, signToken(user), cookieOptions());
  res.status(201).json({ user: { id: String(user._id), name: user.name, email: user.email } });
});

r.post('/login', limiter, async (req, res) => {
  const body = parse(z.object({ email: zEmail, password: z.string().min(1).max(200) }), req.body);
  const user = await User.findOne({ email: body.email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) throw unauthorized('Incorrect email or password');
  res.cookie(COOKIE_NAME, signToken(user), cookieOptions());
  res.json({ user: { id: String(user._id), name: user.name, email: user.email } });
});

r.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});

r.get('/me', async (req, res) => {
  const id = await currentUserId(req);
  if (!id) throw unauthorized();
  const user = await User.findById(id).lean();
  res.json({ user: { id, name: user.name, email: user.email } });
});

/** Change password (signs out every other device). */
r.post('/password', limiter, async (req, res) => {
  const id = await currentUserId(req);
  if (!id) throw unauthorized();
  const body = parse(z.object({ current: z.string().min(1).max(200), password: zPassword }), req.body);
  const user = await User.findById(id).select('+passwordHash');
  if (!(await bcrypt.compare(body.current, user.passwordHash))) throw badRequest('Current password is wrong');
  user.passwordHash = await bcrypt.hash(body.password, 12);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  res.cookie(COOKIE_NAME, signToken(user), cookieOptions());
  res.json({ ok: true });
});

export function clearSession(res) {
  res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined });
}

export default r;
