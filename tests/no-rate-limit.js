// Preloaded into the bot process by the tests, which press buttons faster than any person.
import { RATE_LIMIT, REMINDERS } from '../src/config/constants.js';

RATE_LIMIT.max = Infinity;

// Only the tests of the reminders let them run this often.
if (process.env.TEST_REMINDER_INTERVAL_MS) REMINDERS.intervalMs = Number(process.env.TEST_REMINDER_INTERVAL_MS);
