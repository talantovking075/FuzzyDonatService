import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    telegramId: { type: Number, required: true, unique: true, immutable: true },
    username: { type: String, default: null, maxlength: 64 },
    firstName: { type: String, default: '', maxlength: 256 },
    // True while the user has blocked the bot, so broadcasts can skip them.
    isBlocked: { type: Boolean, default: false },
  },
  { timestamps: true },
);

userSchema.index({ createdAt: -1 });
userSchema.index({ isBlocked: 1, _id: 1 });

export const User = mongoose.model('User', userSchema);
