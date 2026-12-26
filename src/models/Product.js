import mongoose from 'mongoose';
import { CURRENCY, MAX_PRICE, PRODUCT_TYPE_LABEL } from '../config/constants.js';
import { CUSTOMER_FIELD_KEYS } from '../config/customerFields.js';

const productSchema = new mongoose.Schema(
  {
    gameId: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 64 },
    // Text, because some packages are combined quantities such as "400/500".
    amount: { type: String, required: true, trim: true, maxlength: 32 },
    price: { type: Number, required: true, min: 1, max: MAX_PRICE, validate: Number.isSafeInteger },
    currency: { type: String, required: true, enum: [CURRENCY], default: CURRENCY },
    productType: { type: String, required: true, enum: Object.keys(PRODUCT_TYPE_LABEL), default: 'currency' },
    requiredFields: {
      type: [{ type: String, enum: CUSTOMER_FIELD_KEYS }],
      validate: { validator: (fields) => fields.length > 0, message: 'At least one customer field is required' },
    },
    isActive: { type: Boolean, default: true },
    // False until somebody checked the price; the admin panel shows a warning.
    priceVerified: { type: Boolean, default: false },
    // Set when the admin uploads a custom photo (stored in the ProductImage collection); used to cache-bust the URL.
    imageUpdatedAt: { type: Date, default: null },
    // Identifies seeded products so that re-seeding never duplicates or overwrites them.
    seedKey: { type: String, immutable: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

productSchema.index({ gameId: 1, deletedAt: 1, isActive: 1, productType: 1, price: 1 });
productSchema.index({ seedKey: 1 }, { unique: true, sparse: true });

export const Product = mongoose.model('Product', productSchema);
