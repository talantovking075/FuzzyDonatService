import mongoose from 'mongoose';
import { CURRENCY, ORDER_STATUS, PAYMENT_STATUS } from '../config/constants.js';

const ObjectId = mongoose.Schema.Types.ObjectId;

const customerInfoSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    value: { type: String, required: true, maxlength: 200 },
  },
  { _id: false },
);

// Everything the customer agreed to is immutable: later catalog changes never touch existing orders.
const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, immutable: true },
    userId: { type: ObjectId, ref: 'User', required: true, immutable: true },
    productId: { type: ObjectId, ref: 'Product', required: true, immutable: true },
    gameNameSnapshot: { type: String, required: true, immutable: true },
    productNameSnapshot: { type: String, required: true, immutable: true },
    amountSnapshot: { type: String, required: true, immutable: true },
    priceSnapshot: { type: Number, required: true, min: 1, immutable: true },
    currency: { type: String, required: true, enum: [CURRENCY], default: CURRENCY, immutable: true },
    customerInfo: { type: [customerInfoSchema], required: true, immutable: true },
    status: { type: String, required: true, enum: Object.values(ORDER_STATUS), default: ORDER_STATUS.PENDING },
    paymentProvider: { type: String, required: true, immutable: true },
    paymentStatus: { type: String, required: true, enum: Object.values(PAYMENT_STATUS) },
    // One per confirmation screen; the unique index makes duplicate submissions impossible.
    idempotencyKey: { type: String, required: true, unique: true, immutable: true },
    // False until the Super Admin received the notification; retried after a restart.
    adminNotified: { type: Boolean, default: false },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ createdAt: 1 }, { name: 'unnotified', partialFilterExpression: { adminNotified: false } });

export const Order = mongoose.model('Order', orderSchema);
