import { PAGE_SIZE } from '../config/constants.js';

/** Runs a paged query. Out-of-range pages (stale buttons) are clamped to the last page. */
export async function paginate(model, filter, { sort, page = 0, size = PAGE_SIZE, populate } = {}) {
  const total = await model.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(0, page), pages - 1);
  const query = model.find(filter).sort(sort).skip(current * size).limit(size);
  if (populate) query.populate(populate);
  return { items: await query, page: current, pages, total };
}
