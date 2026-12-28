import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const opts = { timestamps: true };

/** A person who can sign in. Accounts are made by an admin. Passwords are stored only as a bcrypt hash. */
const userSchema = new Schema(
  {
    name: { type: String, trim: true, maxlength: 120, default: '' },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 200 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['admin', 'user'], default: 'user' },
    /** Turned-off accounts can't sign in; their rooms are kept. */
    active: { type: Boolean, default: true },
    lastLoginAt: Date,
    /** Set when an admin chose the password; the person must pick their own at their next sign-in. */
    mustChangePassword: { type: Boolean, default: false },
    /** Bumped to sign out every device (password change, "sign out everywhere", turning the account off). */
    tokenVersion: { type: Number, default: 0 },
  },
  opts,
);
export const User = model('User', userSchema);

/** One measured room (walls, doors, windows, fixtures). The whole room is kept as one document, as the app sends it. */
const roomSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    roomId: { type: String, required: true, maxlength: 80 },
    data: { type: Schema.Types.Mixed, required: true },
    clientUpdated: Number,
  },
  { ...opts, minimize: false },
);
roomSchema.index({ userId: 1, roomId: 1 }, { unique: true });
export const RoomMeasure = model('RoomMeasure', roomSchema);

/** A photo of a room or one wall, already shrunk to a small JPEG (data URL). Kept apart so rooms stay small. */
const photoSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    roomId: { type: String, required: true, maxlength: 80 },
    photoId: { type: String, required: true, maxlength: 80 },
    data: { type: String, required: true },
  },
  opts,
);
photoSchema.index({ userId: 1, roomId: 1, photoId: 1 }, { unique: true });
export const RoomPhoto = model('RoomPhoto', photoSchema);
