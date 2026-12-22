import mongoose from 'mongoose';

/** Unfinished conversation of a user (order draft or admin form). Removed automatically when it expires. */
const sessionSchema = new mongoose.Schema({
  telegramId: { type: Number, required: true, unique: true },
  state: { type: mongoose.Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, required: true },
});

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export const Session = mongoose.model('Session', sessionSchema);
