import mongoose from 'mongoose';

const priceHistorySchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, immutable: true },
  oldPrice: { type: Number, required: true, immutable: true },
  newPrice: { type: Number, required: true, immutable: true },
  adminTelegramId: { type: Number, required: true, immutable: true },
  changedAt: { type: Date, default: Date.now, immutable: true },
});

priceHistorySchema.index({ productId: 1, changedAt: -1 });

export const PriceHistory = mongoose.model('PriceHistory', priceHistorySchema);
