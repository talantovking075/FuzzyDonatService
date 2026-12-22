import { BROADCAST } from '../config/constants.js';
import { Broadcast, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKey } from '../utils/database.js';
import { logger } from '../utils/logger.js';
import { sleep } from '../utils/sleep.js';
import { isBlockedByUser } from '../utils/telegram.js';
import { broadcastResultText } from '../utils/views.js';
import { logAdminAction } from './admin-log.service.js';
import { markBlocked } from './user.service.js';

const isSourceMissing = (error) => /message to copy not found|message can't be copied/i.test(error?.message ?? '');

export function createBroadcastService({ telegram, adminId, notifier }) {
  const recipients = { telegramId: { $ne: adminId }, isBlocked: false, bannedAt: null };
  let stopping = false;
  let running = null;
  let pausedUntil = 0;

  /** Returns 'sent', 'blocked' or 'failed'. */
  async function deliver(broadcast, user) {
    for (let attempt = 1; ; attempt += 1) {
      const pause = pausedUntil - Date.now();
      if (pause > 0) await sleep(pause);
      try {
        await telegram.copyMessage(user.telegramId, broadcast.fromChatId, broadcast.messageId);
        return 'sent';
      } catch (error) {
        if (isSourceMissing(error)) throw error;
        if (isBlockedByUser(error)) {
          await markBlocked(user.telegramId);
          return 'blocked';
        }
        const retryAfter = error.response?.parameters?.retry_after;
        if (retryAfter) pausedUntil = Math.max(pausedUntil, Date.now() + retryAfter * 1000);
        // Other API answers (4xx) are final. Without an answer it is unknown whether the message
        // arrived, so it is not repeated either.
        const temporary = retryAfter || error.response?.error_code >= 500;
        if (!temporary || attempt >= BROADCAST.maxAttempts) return 'failed';
        if (!retryAfter) await sleep(attempt * 1000);
      }
    }
  }

  async function finish(broadcast, status) {
    broadcast.status = status;
    broadcast.finishedAt = new Date();
    await broadcast.save();
    const { total, sent, blocked, failed } = broadcast;
    await logAdminAction({
      adminId,
      action: `broadcast.${status}`,
      targetType: 'Broadcast',
      targetId: broadcast.id,
      newValue: { total, sent, blocked, failed },
    });
  }

  const resumeRows = (broadcast) =>
    broadcast.status === 'interrupted' ? [[{ text: '▶️ Davom ettirish', callback_data: `a:b:res:${broadcast.id}` }]] : [];

  const report = (broadcast) => notifier.admin(broadcastResultText(broadcast), resumeRows(broadcast));

  async function run(broadcast) {
    let status = 'completed';
    try {
      for (;;) {
        if (stopping) {
          status = 'interrupted';
          break;
        }
        const startedAt = Date.now();
        const filter = broadcast.lastUserId ? { ...recipients, _id: { $gt: broadcast.lastUserId } } : recipients;
        const users = await User.find(filter).sort({ _id: 1 }).limit(BROADCAST.batchSize);
        if (users.length === 0) break;
        for (const result of await Promise.all(users.map((user) => deliver(broadcast, user)))) broadcast[result] += 1;
        broadcast.lastUserId = users.at(-1)._id;
        await broadcast.save();
        const rest = BROADCAST.batchIntervalMs - (Date.now() - startedAt);
        if (rest > 0) await sleep(rest);
      }
    } catch (error) {
      logger.error('Broadcast stopped', error);
      status = isSourceMissing(error) ? 'failed' : 'interrupted';
    }
    try {
      await finish(broadcast, status);
      await report(broadcast);
    } catch (error) {
      logger.error('Broadcast result could not be saved', error);
    }
  }

  function startInBackground(broadcast) {
    running = run(broadcast).finally(() => {
      running = null;
    });
  }

  const alreadyRunning = () => new AppError('Boshqa xabar tarqatilmoqda. U tugashini kuting.');

  return {
    countRecipients: () => User.countDocuments(recipients),

    async start({ fromChatId, messageId, idempotencyKey }) {
      let broadcast;
      try {
        broadcast = await Broadcast.create({
          adminTelegramId: adminId,
          fromChatId,
          messageId,
          idempotencyKey,
          total: await User.countDocuments(recipients),
        });
      } catch (error) {
        if (isDuplicateKey(error)) throw alreadyRunning();
        throw error;
      }
      await logAdminAction({
        adminId,
        action: 'broadcast.start',
        targetType: 'Broadcast',
        targetId: broadcast.id,
        newValue: { total: broadcast.total },
      });
      startInBackground(broadcast);
      return broadcast;
    },

    async resume(id) {
      let broadcast;
      try {
        broadcast = await Broadcast.findOneAndUpdate(
          { _id: id, status: 'interrupted' },
          { $set: { status: 'running', finishedAt: null } },
          { returnDocument: 'after' },
        );
      } catch (error) {
        if (isDuplicateKey(error)) throw alreadyRunning();
        throw error;
      }
      if (!broadcast) throw new AppError('Bu tarqatma allaqachon davom ettirilgan yoki tugagan.');
      startInBackground(broadcast);
      return broadcast;
    },

    /** After a crash: a broadcast that is still "running" lost its process. The admin decides about resuming. */
    async recover() {
      const broadcast = await Broadcast.findOne({ status: 'running' });
      if (!broadcast) return;
      await finish(broadcast, 'interrupted');
      await report(broadcast);
    },

    /** Finishes the current batch and saves the position. */
    async stop() {
      stopping = true;
      await running;
    },
  };
}
