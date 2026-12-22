import { CHANNELS } from '../config/channels.js';
import { User } from '../models/index.js';
import { logger } from '../utils/logger.js';

const hasLeft = (member) => member.status === 'left' || (member.status === 'restricted' && !member.is_member);

/**
 * Splits the channels a user is not known to be in: `missing` ones the user has not joined,
 * `unknown` ones Telegram gives no answer for, usually because the bot is not an administrator there.
 */
export async function checkSubscriptions(telegram, telegramId) {
  const results = await Promise.allSettled(CHANNELS.map((channel) => telegram.getChatMember(`@${channel}`, telegramId)));
  return {
    missing: CHANNELS.filter((_, i) => results[i].status === 'fulfilled' && hasLeft(results[i].value)),
    unknown: CHANNELS.filter((_, i) => results[i].status === 'rejected'),
  };
}

/** Remembers that the user says they joined, for channels the bot cannot check. */
export const confirmChannels = (userId) => User.updateOne({ _id: userId }, { $set: { channelsConfirmedAt: new Date() } });

/** Tells in the log for which channels the subscription cannot be checked. */
export async function reportChannelAccess(telegram, botId) {
  const results = await Promise.allSettled(CHANNELS.map((channel) => telegram.getChatMember(`@${channel}`, botId)));
  const blind = CHANNELS.filter((_, i) => results[i].value?.status !== 'administrator');
  if (blind.length === 0) logger.info('Subscriptions are checked in all channels');
  else logger.warn('Make the bot an administrator of these channels, their subscriptions cannot be checked', { channels: blind.join(', ') });
}
