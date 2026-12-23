import { AppError } from "./app-error.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export function parsePagination(query = {}) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);

  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new AppError(`Pagination requires page >= 1 and limit between 1 and ${MAX_LIMIT}.`, 400, "INVALID_PAGINATION");
  }

  return { page, limit, skip: (page - 1) * limit };
}

export function buildPageMetadata(totalItems, { page, limit }) {
  return {
    page,
    limit,
    totalItems,
    totalPages: Math.ceil(totalItems / limit),
  };
}
