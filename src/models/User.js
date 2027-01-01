import mongoose from 'mongoose';
import { LANGUAGES } from '../utils/i18n.js';

const userSchema = new mongoose.Schema(
  {
    telegramId: { type: Number, required: true, unique: true, immutable: true },
    username: { type: String, default: null, maxlength: 64 },
    firstName: { type: String, default: '', maxlength: 256 },
    // Chosen by the customer; until then the language of their Telegram app decides, see i18n.js.
    language: { type: String, enum: LANGUAGES },
    languageCode: { type: String, default: null, maxlength: 35 },
    // True while the user has blocked the bot, so broadcasts can skip them.
    isBlocked: { type: Boolean, default: false },
    // Set while the admin does not let the customer use the shop.
    bannedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

userSchema.index({ createdAt: -1 });
userSchema.index({ isBlocked: 1, _id: 1 });

export const User = mongoose.model('User', userSchema);
