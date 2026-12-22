import mongoose from 'mongoose';

/** What a customer picked so far. Prices are never stored here, they always come from the products. */
const cartSchema = new mongoose.Schema(
  {
    telegramId: { type: Number, required: true, unique: true, immutable: true },
    items: [
      {
        _id: false,
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        quantity: { type: Number, required: true, min: 1 },
      },
    ],
  },
  { timestamps: true },
);

cartSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

export const Cart = mongoose.model('Cart', cartSchema);
