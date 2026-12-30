// Quản lý EduPoints, cập nhật số dư và ghi sổ biến động điểm.
import type mongoose from 'mongoose';
import { models } from '../../models.js';
import { fail } from '../../middlewares/errors.js';

export async function delta(user: string, key: string, amount: number, reason: string, session: mongoose.ClientSession, reward?: { rewardKind: string; pair?: string }) {
  const filter = amount < 0 ? { _id: user, points: { $gte: -amount } } : { _id: user };
  const result = await models.users.findOneAndUpdate(filter, { $inc: { points: amount } }, { session,new:true }).select("points");
  if (!result) return fail(409, 'Không đủ điểm hoặc hồ sơ không còn tồn tại.');
  await models.points.create([{ user, key, amount, reason, balanceAfter:result.points, ...reward }], { session });
}

export function vietnamDayStart(now = new Date()) {
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);
  return new Date(date + 'T00:00:00+07:00');
}
