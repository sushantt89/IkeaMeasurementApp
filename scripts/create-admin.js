/* Make an admin account, or turn an existing account into an admin (and set its password).
   Usage: npm run create-admin -- you@example.com "password (8+ characters)" "Your name" */
import mongoose from 'mongoose';
import { env } from '../server/config.js';
import { User } from '../server/models.js';
import { hashPassword } from '../server/auth.js';

const [emailArg, password, name = ''] = process.argv.slice(2);
const email = (emailArg || '').trim().toLowerCase();
if (!email || !password || password.length < 8) {
  console.error('Usage: npm run create-admin -- you@example.com "password (8+ characters)" "Your name"');
  process.exit(1);
}
await mongoose.connect(env.MONGODB_URI);
const existing = await User.findOne({ email });
if (existing) {
  existing.role = 'admin'; existing.active = true;
  existing.passwordHash = await hashPassword(password);
  existing.tokenVersion = (existing.tokenVersion || 0) + 1;
  if (name) existing.name = name;
  await existing.save();
  console.log(`${email} is now an admin, with the new password.`);
} else {
  await User.create({ name, email, passwordHash: await hashPassword(password), role: 'admin' });
  console.log(`Created admin account ${email}.`);
}
await mongoose.disconnect();
