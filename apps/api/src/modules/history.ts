// Phân trang lịch sử bằng mốc thời gian và mã bản ghi trước đó.
import { objectId } from '../validation.js';
import { fail } from '../middlewares/errors.js';

// Keep the cursor within the caller's scope, including when two events share a timestamp.
export async function olderThan(before: unknown, lookup: (id: string) => PromiseLike<{createdAt: Date} | null>) {
  if (before === undefined) return {};
  const id = objectId.parse(before);
  const row = await lookup(id);
  if (!row) return fail(400, 'Mốc lịch sử không hợp lệ.');
  return { $or: [{ createdAt: { $lt: row.createdAt } }, { createdAt: row.createdAt, _id: { $lt: id } }] };
}
