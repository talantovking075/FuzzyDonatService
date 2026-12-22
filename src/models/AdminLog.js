import mongoose from 'mongoose';

const { Mixed } = mongoose.Schema.Types;

const adminLogSchema = new mongoose.Schema(
  {
    adminTelegramId: { type: Number, required: true, immutable: true },
    action: { type: String, required: true, immutable: true },
    targetType: { type: String, required: true, immutable: true },
    targetId: { type: String, required: true, immutable: true },
    // Human-readable name of the target at the time of the action.
    targetLabel: { type: String, default: '', immutable: true },
    oldValue: { type: Mixed, default: null, immutable: true },
    newValue: { type: Mixed, default: null, immutable: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

adminLogSchema.index({ createdAt: -1 });

export const AdminLog = mongoose.model('AdminLog', adminLogSchema);
