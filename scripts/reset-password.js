/* Set a new password for an account (there is no email reset), and sign it out everywhere.
   Usage: npm run reset-password -- you@example.com "new password" */
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from '../server/config.js';
import { User } from '../server/models.js';

const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error('Usage: npm run reset-password -- you@example.com "new password (8+ characters)"');
  process.exit(1);
}
await mongoose.connect(env.MONGODB_URI);
const user = await User.findOne({ email: email.trim().toLowerCase() });
if (!user) { console.error(`No account with email ${email}`); await mongoose.disconnect(); process.exit(1); }
user.passwordHash = await bcrypt.hash(password, 12);
user.tokenVersion = (user.tokenVersion || 0) + 1;
await user.save();
console.log(`Password changed for ${user.email}. Every device has been signed out.`);
await mongoose.disconnect();
