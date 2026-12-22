import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    telegramId: { type: Number, required: true, unique: true, immutable: true },
    username: { type: String, default: null, maxlength: 64 },
    firstName: { type: String, default: '', maxlength: 256 },
    // True while the user has blocked the bot, so broadcasts can skip them.
    isBlocked: { type: Boolean, default: false },
    // Set while the admin does not let the customer use the shop.
    bannedAt: { type: Date, default: null },
    // When the customer said they joined the channels.
    channelsConfirmedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

userSchema.index({ createdAt: -1 });
userSchema.index({ isBlocked: 1, _id: 1 });

export const User = mongoose.model('User', userSchema);
