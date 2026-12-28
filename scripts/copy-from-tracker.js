/* Copy one person's houses, rooms and photos from the Personal Tracker's database into Room Measure.
   Their account comes across too (same email, same password), unless it already exists here.
   Nothing in the tracker is changed. Running it again updates rooms instead of duplicating them.

   Usage:
     TRACKER_MONGODB_URI="mongodb+srv://…/personal-tracker" npm run copy-from-tracker -- you@example.com
   MONGODB_URI (in .env) is Room Measure's own database. */
import mongoose from 'mongoose';
import { env } from '../server/config.js';
import { User, RoomMeasure, RoomPhoto } from '../server/models.js';

const email = (process.argv[2] || '').trim().toLowerCase();
const trackerUri = process.env.TRACKER_MONGODB_URI;
if (!email || !trackerUri) {
  console.error('Usage: TRACKER_MONGODB_URI="<tracker connection string>" npm run copy-from-tracker -- you@example.com');
  process.exit(1);
}
if (trackerUri === env.MONGODB_URI) {
  console.error('TRACKER_MONGODB_URI and MONGODB_URI are the same database — point MONGODB_URI at Room Measure\'s own database.');
  process.exit(1);
}

const tracker = await mongoose.createConnection(trackerUri).asPromise();
await mongoose.connect(env.MONGODB_URI);

const tUser = await tracker.collection('users').findOne({ email }, { projection: { name: 1, email: 1, passwordHash: 1 } });
if (!tUser) { console.error(`No tracker account with email ${email}`); process.exit(1); }

let user = await User.findOne({ email });
if (!user) {
  if (!tUser.passwordHash) { console.error('That tracker account has no password (Google sign-in only). Create the account in Room Measure first, then run this again.'); process.exit(1); }
  user = await User.create({ name: tUser.name || '', email, passwordHash: tUser.passwordHash });
  console.log(`Created Room Measure account for ${email} (same password as the tracker)`);
} else console.log(`Using existing Room Measure account ${email}`);

const rooms = await tracker.collection('roommeasures').find({ userId: tUser._id }).toArray();
for (const r of rooms) {
  await RoomMeasure.updateOne({ userId: user._id, roomId: r.roomId }, { $set: { data: r.data, clientUpdated: r.clientUpdated } }, { upsert: true });
}
let photos = 0;
for await (const p of tracker.collection('roomphotos').find({ userId: tUser._id })) {
  await RoomPhoto.updateOne({ userId: user._id, roomId: p.roomId, photoId: p.photoId }, { $set: { data: p.data } }, { upsert: true });
  photos++;
}
const houses = new Set(rooms.map((r) => r.data?.houseId)).size;
console.log(`Copied ${rooms.length} room(s) in ${houses} house(s) and ${photos} photo(s).`);
await tracker.close();
await mongoose.disconnect();
