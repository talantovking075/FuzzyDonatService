import mongoose from 'mongoose';
import { CUSTOMER_FIELD_KEYS } from '../config/customerFields.js';

const gameSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 64 },
    slug: { type: String, required: true, unique: true, immutable: true, match: /^[a-z\d]+(-[a-z\d]+)*$/ },
    emoji: { type: String, required: true, maxlength: 16 },
    description: { type: String, default: '', maxlength: 500 },
    imageUrl: { type: String, default: null, maxlength: 500 },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0, min: 0 },
    // Copied to products that are added to this category.
    defaultRequiredFields: { type: [{ type: String, enum: CUSTOMER_FIELD_KEYS }], default: ['delivery_info'] },
    // Soft deletion: old orders keep a valid reference.
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

gameSchema.index({ deletedAt: 1, isActive: 1, sortOrder: 1 });

export const Game = mongoose.model('Game', gameSchema);
