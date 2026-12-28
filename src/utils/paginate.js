import { PAGE_SIZE } from '../config/constants.js';

/** Runs a paged query. Pages count from 0. Out-of-range pages (stale buttons) are clamped to the last page. */
export async function paginate(model, filter, { sort, page = 0, size = PAGE_SIZE, populate } = {}) {
  const total = await model.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(0, page), pages - 1);
  const query = model.find(filter).sort(sort).skip(current * size).limit(size);
  if (populate) query.populate(populate);
  return { items: await query, page: current, pages, total };
}

/** Every item of a paged lister, following its own page size. */
export async function collectPages(lister) {
  const items = [];
  for (let page = 0; ; page += 1) {
    const result = await lister(page);
    items.push(...result.items);
    if (page >= result.pages - 1) return items;
  }
}

/** The HTTP API counts pages from 1: turns ?page=N into the 0-based page of paginate(). */
export const pageFromQuery = (value) => Math.max(1, Math.trunc(Number(value)) || 1) - 1;

/** The paging part of an HTTP answer, counted from 1 again. */
export const pageInfo = ({ page, pages, total }) => ({ page: page + 1, pages, total });
