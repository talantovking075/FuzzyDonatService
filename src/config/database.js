import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';
import { sleep } from '../utils/sleep.js';
import * as models from '../models/index.js';

mongoose.set('strictQuery', 'throw');
// Fail fast instead of silently queueing operations while Atlas is unreachable.
mongoose.set('bufferCommands', false);
mongoose.set('autoIndex', false);
mongoose.set('autoCreate', false);

let listenersAttached = false;

function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  mongoose.connection.on('error', (error) => logger.error('MongoDB error', error));
}

export async function connectDatabase(uri, { attempts = 5 } = {}) {
  attachListeners();
  for (let attempt = 1; ; attempt += 1) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 20 });
      break;
    } catch (error) {
      logger.error(`MongoDB connection failed (attempt ${attempt}/${attempts})`, error);
      if (attempt >= attempts) throw error;
      await sleep(Math.min(2 ** attempt * 1000, 15_000));
    }
  }
  // Creates missing collections and indexes, never drops anything.
  await Promise.all(Object.values(models).map((model) => model.createIndexes()));
  logger.info('MongoDB connected', { database: mongoose.connection.name });
}

export const isDatabaseReady = () => mongoose.connection.readyState === 1;

export async function disconnectDatabase() {
  await mongoose.disconnect();
}
