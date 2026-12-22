import mongoose from 'mongoose';

/** Key/value store: order counter, polling lock, "about" text. */
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, immutable: true },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

export const Setting = mongoose.model('Setting', settingSchema);
