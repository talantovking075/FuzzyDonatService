import mongoose from 'mongoose';

const broadcastSchema = new mongoose.Schema(
  {
    adminTelegramId: { type: Number, required: true, immutable: true },
    // The admin's original message is copied to every recipient, so any message type works.
    fromChatId: { type: Number, required: true, immutable: true },
    messageId: { type: Number, required: true, immutable: true },
    idempotencyKey: { type: String, required: true, unique: true, immutable: true },
    status: { type: String, required: true, enum: ['running', 'completed', 'interrupted', 'failed'], default: 'running' },
    total: { type: Number, default: 0 },
    sent: { type: Number, default: 0 },
    blocked: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    // Recipients up to this user were processed; an interrupted broadcast continues after it.
    lastUserId: { type: mongoose.Schema.Types.ObjectId, default: null },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// At most one broadcast can run at a time.
broadcastSchema.index({ status: 1 }, { unique: true, partialFilterExpression: { status: 'running' } });

export const Broadcast = mongoose.model('Broadcast', broadcastSchema);
