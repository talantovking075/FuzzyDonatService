// Preloaded into the bot process by the tests, which press buttons faster than any person.
import { RATE_LIMIT } from '../src/config/constants.js';

RATE_LIMIT.max = Infinity;
