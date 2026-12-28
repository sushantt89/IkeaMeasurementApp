import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User, RoomMeasure, RoomPhoto } from './models.js';
import { parse, badRequest, notFound } from './http.js';
import { hashPassword, zEmail, zPassword } from './auth.js';
import { env } from './config.js';

/** Admin API: everything here needs an admin (see requireAdmin in app.js). */
const r = Router();
const zObjectId = z.string().refine((s) => mongoose.isValidObjectId(s), 'Unknown user');

/** Per-user room, house and photo counts, plus photo storage. */
async function usage() {
  const rooms = await RoomMeasure.aggregate([{ $group: { _id: '$userId', rooms: { $sum: 1 }, houses: { $addToSet: '$data.houseId' }, last: { $max: '$updatedAt' } } }]);
  const photos = await RoomPhoto.aggregate([{ $group: { _id: '$userId', photos: { $sum: 1 }, bytes: { $sum: { $strLenBytes: '$data' } } } }]);
  const m = new Map();
  rooms.forEach((x) => m.set(String(x._id), { rooms: x.rooms, houses: x.houses.filter(Boolean).length, lastActivity: x.last }));
  photos.forEach((x) => { const v = m.get(String(x._id)) || { rooms: 0, houses: 0 }; v.photos = x.photos; v.photoBytes = x.bytes; m.set(String(x._id), v); });
  return m;
}
const shape = (u, use = {}) => ({
  id: String(u._id), name: u.name, email: u.email, role: u.role, active: u.active !== false,
  createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null, lastActivity: use.lastActivity || null,
  houses: use.houses || 0, rooms: use.rooms || 0, photos: use.photos || 0, photoBytes: use.photoBytes || 0,
});
async function activeAdmins(exceptId) {
  return User.countDocuments({ role: 'admin', active: { $ne: false }, ...(exceptId ? { _id: { $ne: exceptId } } : {}) });
}

r.get('/overview', async (_req, res) => {
  const use = await usage();
  let houses = 0, rooms = 0, photos = 0, bytes = 0;
  use.forEach((v) => { houses += v.houses || 0; rooms += v.rooms || 0; photos += v.photos || 0; bytes += v.photoBytes || 0; });
  const [users, active, admins] = await Promise.all([User.countDocuments(), User.countDocuments({ active: { $ne: false } }), User.countDocuments({ role: 'admin' })]);
  res.json({ users, active, admins, houses, rooms, photos, photoBytes: bytes, appUrl: env.APP_URL });
});

r.get('/users', async (_req, res) => {
  const [users, use] = await Promise.all([User.find().sort({ createdAt: 1 }).lean(), usage()]);
  res.json({ items: users.map((u) => shape(u, use.get(String(u._id)))) });
});

r.post('/users', async (req, res) => {
  const b = parse(z.object({ name: z.string().trim().max(120).optional().default(''), email: zEmail, password: zPassword, role: z.enum(['admin', 'user']).default('user') }), req.body);
  if (await User.exists({ email: b.email })) throw badRequest('There is already an account with that email');
  const u = await User.create({ name: b.name, email: b.email, passwordHash: await hashPassword(b.password), role: b.role, mustChangePassword: true });
  res.status(201).json({ user: shape(u.toObject()) });
});

r.patch('/users/:id', async (req, res) => {
  const id = parse(zObjectId, req.params.id);
  const b = parse(z.object({ name: z.string().trim().max(120).optional(), email: zEmail.optional(), role: z.enum(['admin', 'user']).optional(), active: z.boolean().optional() }), req.body);
  const u = await User.findById(id);
  if (!u) throw notFound('Unknown user');
  const self = id === req.userId;
  if (self && (b.role === 'user' || b.active === false)) throw badRequest('You can’t remove your own admin access or turn off your own account');
  const losingAdmin = u.role === 'admin' && u.active !== false && (b.role === 'user' || b.active === false);
  if (losingAdmin && (await activeAdmins(id)) === 0) throw badRequest('Keep at least one active admin');
  if (b.email && b.email !== u.email && (await User.exists({ email: b.email }))) throw badRequest('There is already an account with that email');
  if (b.name !== undefined) u.name = b.name;
  if (b.email) u.email = b.email;
  if (b.role) u.role = b.role;
  if (b.active !== undefined && b.active !== u.active) { u.active = b.active; if (!b.active) u.tokenVersion = (u.tokenVersion || 0) + 1; }
  await u.save();
  res.json({ user: shape(u.toObject()) });
});

r.post('/users/:id/password', async (req, res) => {
  const id = parse(zObjectId, req.params.id);
  const { password } = parse(z.object({ password: zPassword }), req.body);
  const u = await User.findById(id);
  if (!u) throw notFound('Unknown user');
  u.passwordHash = await hashPassword(password);
  u.mustChangePassword = id !== req.userId; // someone else's: they choose their own at next sign-in
  if (id !== req.userId) u.tokenVersion = (u.tokenVersion || 0) + 1; // their other devices must sign in again
  await u.save();
  res.json({ ok: true });
});

r.post('/users/:id/signout', async (req, res) => {
  const id = parse(zObjectId, req.params.id);
  if (id === req.userId) throw badRequest('Use Log out to sign yourself out');
  const u = await User.findByIdAndUpdate(id, { $inc: { tokenVersion: 1 } });
  if (!u) throw notFound('Unknown user');
  res.json({ ok: true });
});

r.delete('/users/:id', async (req, res) => {
  const id = parse(zObjectId, req.params.id);
  if (id === req.userId) throw badRequest('You can’t delete your own account');
  const u = await User.findById(id);
  if (!u) throw notFound('Unknown user');
  if (u.role === 'admin' && u.active !== false && (await activeAdmins(id)) === 0) throw badRequest('Keep at least one active admin');
  const [rooms, photos] = await Promise.all([RoomMeasure.deleteMany({ userId: id }), RoomPhoto.deleteMany({ userId: id })]);
  await u.deleteOne();
  res.json({ ok: true, deletedRooms: rooms.deletedCount, deletedPhotos: photos.deletedCount });
});

export default r;
