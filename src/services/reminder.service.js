import { REMINDERS } from '../config/constants.js';
import { logger } from '../utils/logger.js';
import { expireUnpaidOrders, listReceiptsToRemind, listUnpaidToRemind, markReceiptsReminded, markUnpaidReminded } from './order.service.js';

/** Looks after orders that stand still. Runs only in the polling instance, so nobody is reminded twice. */
export function createReminderService({ notifier }) {
  let timer = null;
  let running = null;

  async function remindCustomers() {
    for (const order of await listUnpaidToRemind()) {
      // Marked even if the customer cannot be reached: one reminder is enough.
      await markUnpaidReminded(order._id);
      if (order.userId && !order.userId.bannedAt) await notifier.unpaidReminder(order);
    }
  }

  async function cancelUnpaid() {
    for (const order of await expireUnpaidOrders()) {
      if (order.userId && !order.userId.bannedAt) await notifier.orderStatusChanged(order);
    }
  }

  async function remindAdmin() {
    const orders = await listReceiptsToRemind();
    if (orders.length > 0 && (await notifier.receiptsWaiting(orders))) await markReceiptsReminded(orders);
  }

  async function check() {
    for (const step of [remindCustomers, cancelUnpaid, remindAdmin]) {
      await step().catch((error) => logger.error('A reminder step failed', error));
    }
  }

  return {
    start() {
      timer = setInterval(() => {
        running ??= check().finally(() => {
          running = null;
        });
      }, REMINDERS.intervalMs);
    },
    async stop() {
      clearInterval(timer);
      await running;
    },
  };
}
