import mongoose from 'mongoose';

// A product's custom photo, uploaded by the admin. Kept in its own collection so catalog and product
// queries never load the image bytes; it is served by a public, cacheable endpoint.
const productImageSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, unique: true, immutable: true },
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
  },
  { timestamps: true },
);

export const ProductImage = mongoose.model('ProductImage', productImageSchema);
