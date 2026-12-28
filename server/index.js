import mongoose from 'mongoose';
import { env } from './config.js';
import { createApp } from './app.js';
import { ensureFirstAdmin } from './auth.js';

await mongoose.connect(env.MONGODB_URI);
console.log('Connected to MongoDB');
await ensureFirstAdmin();

const server = createApp().listen(env.PORT, () => console.log(`Room Measure running on http://localhost:${env.PORT}`));

const stop = async () => { server.close(); await mongoose.disconnect(); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
