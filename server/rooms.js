import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from './config.js';
import { RoomMeasure, RoomPhoto } from './models.js';
import { parse, badRequest, notFound } from './http.js';

/** Storage for the app's rooms and photos — the same API the Personal Tracker uses, so the app works unchanged. */
const r = Router();
const zId = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/, 'Invalid id');

r.get('/', async (req, res) => {
  const docs = await RoomMeasure.find({ userId: req.userId }).sort({ updatedAt: -1 }).lean();
  res.json({ items: docs.map((d) => d.data) });
});

r.put('/:roomId', async (req, res) => {
  const roomId = parse(zId, req.params.roomId);
  const { data } = parse(z.object({ data: z.record(z.string(), z.unknown()) }), req.body);
  if (data.id !== roomId) throw badRequest('Room id does not match');
  if (!Array.isArray(data.walls)) throw badRequest('Room has no walls');
  await RoomMeasure.updateOne(
    { userId: req.userId, roomId },
    { $set: { data, clientUpdated: typeof data.updated === 'number' ? data.updated : Date.now() } },
    { upsert: true },
  );
  res.json({ ok: true });
});

r.delete('/:roomId', async (req, res) => {
  const roomId = parse(zId, req.params.roomId);
  await RoomMeasure.deleteOne({ userId: req.userId, roomId });
  await RoomPhoto.deleteMany({ userId: req.userId, roomId });
  res.json({ ok: true });
});

/* Photos of a room or wall: one small JPEG (data URL) per photo id. */
r.get('/:roomId/photos/:photoId', async (req, res) => {
  const roomId = parse(zId, req.params.roomId), photoId = parse(zId, req.params.photoId);
  const p = await RoomPhoto.findOne({ userId: req.userId, roomId, photoId }).lean();
  if (!p) throw notFound('Photo not found');
  res.json({ data: p.data });
});

r.put('/:roomId/photos/:photoId', async (req, res) => {
  const roomId = parse(zId, req.params.roomId), photoId = parse(zId, req.params.photoId);
  const { data } = parse(z.object({ data: z.string().max(600_000).regex(/^data:image\/jpeg;base64,/, 'Photo must be a JPEG') }), req.body);
  await RoomPhoto.updateOne({ userId: req.userId, roomId, photoId }, { $set: { data } }, { upsert: true });
  res.json({ ok: true });
});

/* A photo the phone couldn't open itself (iPhone HEIC, very large photos): convert and shrink it here, keep it, send the small JPEG back. */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 } });
r.post('/:roomId/photos/:photoId/original', (req, res, next) => upload.single('file')(req, res, (err) => (err ? next(badRequest(err.message)) : next())), async (req, res) => {
  const roomId = parse(zId, req.params.roomId), photoId = parse(zId, req.params.photoId);
  const f = req.file;
  if (!f || !f.buffer?.length) throw badRequest('No photo received');
  let buf = f.buffer;
  const box = buf.subarray(4, 12).toString('latin1'); // 'ftypheic', 'ftypmif1'…
  if (/image\/hei[cf]/i.test(f.mimetype) || /\.hei[cf]$/i.test(f.originalname || '') || /^ftyp(hei|hev|mif|msf)/.test(box)) {
    const convert = (await import('heic-convert')).default;
    buf = Buffer.from(await convert({ buffer: buf, format: 'JPEG', quality: 0.9 }));
  }
  const sharp = (await import('sharp')).default;
  let out;
  try {
    out = await sharp(buf, { failOn: 'none' }).rotate().resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer({ resolveWithObject: true });
  } catch {
    throw badRequest('That file could not be opened as a photo');
  }
  const data = `data:image/jpeg;base64,${out.data.toString('base64')}`;
  await RoomPhoto.updateOne({ userId: req.userId, roomId, photoId }, { $set: { data } }, { upsert: true });
  res.json({ data, w: out.info.width, h: out.info.height });
});

r.delete('/:roomId/photos/:photoId', async (req, res) => {
  const roomId = parse(zId, req.params.roomId), photoId = parse(zId, req.params.photoId);
  await RoomPhoto.deleteOne({ userId: req.userId, roomId, photoId });
  res.json({ ok: true });
});

export default r;
