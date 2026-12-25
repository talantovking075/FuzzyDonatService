import mongoose from 'mongoose';
import { CURRENCY, ORDER_STATUS, PAYMENT_STATUS, REVIEW_STATUS } from '../config/constants.js';
import { LOGIN_APPROVAL } from '../config/secretFields.js';

const ObjectId = mongoose.Schema.Types.ObjectId;

const customerInfoSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    value: { type: String, required: true, maxlength: 200 },
  },
  { _id: false },
);

const itemSchema = new mongoose.Schema(
  {
    productId: { type: ObjectId, ref: 'Product', required: true },
    gameName: { type: String, required: true },
    productName: { type: String, required: true },
    amount: { type: String, required: true },
    price: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const paymentProofSchema = new mongoose.Schema(
  {
    // Telegram's own file identifiers; the picture itself stays on Telegram's servers.
    // Erased when the order is completed. fileUniqueId stays: it only serves to recognize a reused receipt.
    fileId: { type: String },
    fileUniqueId: { type: String, required: true },
    kind: { type: String, enum: ['photo', 'document'] },
    submittedAt: { type: Date, required: true },
    // Set if the picture was part of an album, so the other pictures of it are recognized.
    mediaGroupId: { type: String },
  },
  { _id: false },
);

const secretSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    // Encrypted, see secretBox.js.
    data: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { _id: false },
);

const secretRequestSchema = new mongoose.Schema(
  // `missing`: the customer answered that they have no such code.
  { key: { type: String, required: true }, requestedAt: { type: Date, required: true }, missing: { type: Boolean } },
  { _id: false },
);

const loginApprovalSchema = new mongoose.Schema(
  { requestedAt: { type: Date, required: true }, answer: { type: String, enum: Object.values(LOGIN_APPROVAL) } },
  { _id: false },
);

const experienceCheckSchema = new mongoose.Schema(
  {
    requestedAt: { type: Date, required: true },
    photoFileId: { type: String, required: true },
    // Numbers 1-6 the customer has picked so far from the screenshot.
    selected: { type: [Number], default: [] },
    answeredAt: { type: Date },
  },
  { _id: false },
);

const reviewSchema = new mongoose.Schema(
  {
    rating: { type: Number, required: true, min: 1, max: 5 },
    text: { type: String, maxlength: 500 },
    // The customer's name is not shown to others.
    anonymous: { type: Boolean, default: false },
    status: { type: String, required: true, enum: Object.values(REVIEW_STATUS) },
    createdAt: { type: Date, required: true },
    channelMessageId: { type: Number },
  },
  { _id: false },
);

// Everything the customer agreed to is immutable: later catalog changes never touch existing orders.
const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, immutable: true },
    userId: { type: ObjectId, ref: 'User', required: true, immutable: true },
    // Name, amount and price per piece of every ordered product.
    items: { type: [itemSchema], immutable: true },
    // Short title for lists, e.g. "60 UC ×2 +1".
    productNameSnapshot: { type: String, required: true, immutable: true },
    // Total of the order.
    priceSnapshot: { type: Number, required: true, min: 1, immutable: true },
    currency: { type: String, required: true, enum: [CURRENCY], default: CURRENCY, immutable: true },
    // Only on orders from before the cart existed: they had exactly one product and no items.
    productId: { type: ObjectId, ref: 'Product', immutable: true },
    gameNameSnapshot: { type: String, immutable: true },
    amountSnapshot: { type: String, immutable: true },
    // Account data for the delivery. Erased when the order is finished.
    customerInfo: { type: [customerInfoSchema], required: true, immutable: true },
    status: { type: String, required: true, enum: Object.values(ORDER_STATUS), default: ORDER_STATUS.PENDING },
    paymentProvider: { type: String, required: true, immutable: true },
    paymentStatus: { type: String, required: true, enum: Object.values(PAYMENT_STATUS) },
    paymentProof: { type: paymentProofSchema, default: undefined },
    secrets: { type: [secretSchema], default: [] },
    // Login data the admin is waiting for.
    secretRequests: { type: [secretRequestSchema], default: [] },
    // The customer was asked to approve the login on their phone (Roblox).
    loginApproval: { type: loginApprovalSchema, default: undefined },
    // Roblox "Which experiences have you joined?": the admin's screenshot and the customer's picks.
    experienceCheck: { type: experienceCheckSchema, default: undefined },
    // Messages in the admin's chat that show login data and still have to be deleted.
    secretMessageIds: { type: [Number], default: [] },
    // One per confirmation screen; the unique index makes duplicate submissions impossible.
    idempotencyKey: { type: String, required: true, unique: true, immutable: true },
    // Since when a receipt is expected (the creation, or the last rejected receipt). Missing on older orders.
    awaitingSince: { type: Date },
    unpaidRemindedAt: { type: Date },
    reviewRemindedAt: { type: Date },
    // Set if the order was cancelled because nobody paid it.
    expiredAt: { type: Date },
    // What the customer thinks about a completed order.
    review: { type: reviewSchema, default: undefined },
    // False while the Super Admin still has to be told about the order or its receipt; retried after a restart.
    adminNotified: { type: Boolean, default: false },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ createdAt: 1 }, { name: 'unnotified', partialFilterExpression: { adminNotified: false } });

orderSchema.index({ 'secrets.expiresAt': 1 }, { sparse: true });
orderSchema.index({ 'paymentProof.fileUniqueId': 1 }, { sparse: true });
orderSchema.index({ 'review.createdAt': -1 }, { sparse: true });

export const Order = mongoose.model('Order', orderSchema);
