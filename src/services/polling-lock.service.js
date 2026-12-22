import { randomUUID } from 'node:crypto';
import { POLLING_LOCK } from '../config/constants.js';
import { Setting } from '../models/index.js';
import { isDuplicateKey } from '../utils/database.js';
import { logger } from '../utils/logger.js';
import { sleep } from '../utils/sleep.js';

const KEY = 'polling_lock';

/**
 * A lease in MongoDB that guarantees one polling instance per database. During a deployment the new
 * instance waits here until the old one has shut down (or, after a crash, until its lease expired).
 */
export function createPollingLock() {
  const owner = randomUUID();
  let timer = null;

  const lease = () => ({ $set: { value: { owner, expiresAt: new Date(Date.now() + POLLING_LOCK.leaseMs) } } });

  async function tryAcquire() {
    try {
      await Setting.updateOne(
        { key: KEY, $or: [{ 'value.owner': owner }, { 'value.expiresAt': { $lt: new Date() } }] },
        lease(),
        { upsert: true },
      );
      return true;
    } catch (error) {
      if (isDuplicateKey(error)) return false; // Someone else holds a valid lease.
      throw error;
    }
  }

  return {
    /** Resolves to true once acquired, or false when `isCancelled()` becomes true first. */
    async acquire(isCancelled) {
      for (let waiting = false; !isCancelled(); ) {
        try {
          if (await tryAcquire()) return true;
          if (!waiting) logger.info('Another instance is polling, waiting for it to stop');
          waiting = true;
        } catch (error) {
          logger.error('Could not acquire the polling lock', error);
        }
        await sleep(POLLING_LOCK.retryMs);
      }
      return false;
    },

    keepAlive(onLost) {
      timer = setInterval(async () => {
        try {
          const { matchedCount } = await Setting.updateOne({ key: KEY, 'value.owner': owner }, lease());
          if (matchedCount === 0) onLost();
        } catch (error) {
          // The database is unreachable, so nobody else can take the lock over either.
          logger.error('Could not renew the polling lock', error);
        }
      }, POLLING_LOCK.renewMs);
    },

    async release() {
      clearInterval(timer);
      await Setting.deleteOne({ key: KEY, 'value.owner': owner });
    },
  };
}
