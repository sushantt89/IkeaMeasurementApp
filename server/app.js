import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { isProd } from './config.js';
import authRoutes, { requireAuth, requireAdmin, currentUser, clearSession } from './auth.js';
import roomRoutes from './rooms.js';
import adminRoutes from './admin.js';
import { errorHandler, notFound } from './http.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Render / other hosting proxies (secure cookies, rate limits by real IP)

  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        manifestSrc: ["'self'"],
        workerSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: isProd ? [] : null,
      },
    },
    strictTransportSecurity: isProd ? undefined : false,
    crossOriginEmbedderPolicy: false,
  }));
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/room-measures', requireAuth, roomRoutes);
  app.use('/api/admin', requireAdmin, adminRoutes);
  app.use('/api', (_req, _res, next) => next(notFound()));

  // Pages: the app and admin need a signed-in user; everyone else goes to the sign-in page
  const noCache = (res) => res.setHeader('Cache-Control', 'no-cache');
  const page = (file, needAdmin = false) => async (req, res) => {
    const u = await currentUser(req);
    // Admins sign in on /admin itself; the normal sign-in page never mentions admin
    if (!u) { if (!needAdmin) return res.redirect(302, '/login'); noCache(res); return res.sendFile(path.join(PUBLIC, 'login.html')); }
    if (u.mustChangePassword) return res.redirect(302, needAdmin ? '/change-password?next=/admin' : '/change-password');
    if (needAdmin && u.role !== 'admin') return res.redirect(302, '/');
    noCache(res); res.sendFile(path.join(PUBLIC, file));
  };
  app.get(['/', '/index.html'], page('index.html'));
  app.get(['/admin', '/admin.html'], page('admin.html', true));
  app.get(['/login', '/login.html'], async (req, res) => {
    if (await currentUser(req)) return res.redirect(302, '/');
    noCache(res); res.sendFile(path.join(PUBLIC, 'login.html'));
  });
  app.get(['/change-password', '/change-password.html'], async (req, res) => {
    if (!(await currentUser(req))) return res.redirect(302, '/login');
    noCache(res); res.sendFile(path.join(PUBLIC, 'change-password.html'));
  });
  app.get('/logout', (req, res) => { clearSession(res); res.redirect(302, req.query.to === 'admin' ? '/admin' : '/login'); });

  app.use(express.static(PUBLIC, {
    index: false,
    setHeaders: (res, file) => {
      // the app's own files change with each update, so browsers always check; the PDF library, font and icons rarely change
      if (/\.(html|js|css|webmanifest)$/.test(file) && !/[\\/]vendor[\\/]/.test(file)) res.setHeader('Cache-Control', 'no-cache');
      else res.setHeader('Cache-Control', 'public, max-age=604800');
    },
  }));
  app.use((_req, res) => res.redirect(302, '/'));
  app.use(errorHandler);
  return app;
}
