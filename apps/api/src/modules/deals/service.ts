import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { handoffDailyRewardLimit, pointsShareReward, standardHandoffReward } from '../../../../../packages/contracts/index.js';
import { models } from '../../models.js';
import { fail } from '../../middlewares/errors.js';
import { delta, vietnamDayStart } from '../points/service.js';
import { userRegion, type User } from '../users/profile.js';

export type DealAction = 'accept' | 'cancel' | 'confirm';

const handoffStates = ['scheduled', 'waiting'];
const exchangeBonus = 'exchange-handoff';
const handoffBonus = 'handoff';
const sevenDays = 7 * 86_400_000;

async function lockParticipants(buyer: string, seller: string, session: mongoose.ClientSession, message: string) {
  // A concurrent restriction or wallet change must cause a retry with fresh account data.
  const participants = await models.users.updateMany({ _id: { $in: [buyer, seller] }, status: { $nin: ['restricted', 'locked'] } },
    { $inc: { dealVersion: 1 } }, { session });
  if (participants.matchedCount !== 2) return fail(403, message);
}

async function rewardHandoff(deal: InstanceType<typeof models.deals>, now: Date, session: mongoose.ClientSession) {
  const exchange = deal.type === 'points';
  const seller = deal.seller!;
  const buyer = deal.buyer!;
  await lockParticipants(buyer, seller, session, 'Một tài khoản hiện không thể xác nhận giao nhận.');
  if (exchange) {
    if (!await models.points.exists({ key: 'hold:' + deal.id }).session(session)) return fail(409, 'Giao dịch chưa tạm giữ điểm.');
    await delta(seller, 'payment:' + deal.id, deal.price!, 'Điểm đổi tài liệu', session);
  }
  await delta(buyer, 'reward:buyer:' + deal.id, 2, 'Thưởng nhận tài liệu qua QR', session);
  const pair = [seller, buyer].sort().join(':');
  const paidToday = await models.points.countDocuments({
    user: seller, rewardKind: { $in: [exchangeBonus, handoffBonus] }, createdAt: { $gte: vietnamDayStart(now) },
  }).session(session);
  if (paidToday >= handoffDailyRewardLimit) return;
  if (exchange && await models.points.exists({ pair, rewardKind: exchangeBonus, createdAt: { $gt: new Date(now.getTime() - sevenDays) } }).session(session)) return;
  const first = exchange && await models.points.countDocuments({ user: seller, rewardKind: exchangeBonus }).session(session) < 3;
  await delta(seller, 'reward:seller:' + deal.id, first ? pointsShareReward : standardHandoffReward,
    exchange ? 'Thưởng chia sẻ tài liệu qua Đổi điểm' : 'Thưởng giao nhận qua QR', session,
    { rewardKind: exchange ? exchangeBonus : handoffBonus, ...(exchange && { pair }) });
}

export function createDeal(user: User, input: { doc: string; location: string; time: string; pickup?: string }) {
  return mongoose.connection.transaction(async session => {
    const doc = await models.docs.findOne({ _id: input.doc, status: 'approved' }).session(session) || fail(404, 'Không tìm thấy tài liệu.');
    if ((doc.type !== 'points' && doc.type !== 'sale') || doc.owner === user.id) return fail(400, 'Chỉ đặt hẹn mới cho tài liệu Đổi điểm hoặc Bán giá rẻ.');
    const seller = await models.users.findById(doc.owner).session(session) || fail(404, 'Không tìm thấy người đăng.');
    if (seller.status === 'locked' || seller.status === 'restricted') return fail(403, 'Người đăng hiện không nhận lịch hẹn mới.');
    if (seller.role === 'admin') return fail(403, 'Bài của tài khoản quản trị không nhận đặt hẹn.');
    const buyer = await models.users.findById(user.id).session(session) || fail(404, 'Không tìm thấy hồ sơ người nhận.');
    if (!userRegion(buyer) || userRegion(seller) !== userRegion(buyer)) return fail(403, 'Chỉ giao nhận trong cùng khu vực.');
    await lockParticipants(user.id, seller.id, session, 'Một tài khoản hiện không thể tạo lịch hẹn.');
    if (doc.type === 'points' && buyer.points < doc.price!) {
      return fail(409, `Không đủ điểm. Bạn có ${buyer.points} điểm, cần thêm ${doc.price! - buyer.points} điểm để đặt lịch.`);
    }
    if (await models.deals.exists({ doc: doc.id, status: 'completed' }).session(session)) return fail(409, 'Tài liệu đã được giao.');
    const available = await models.docs.updateOne({ _id: doc.id, status: 'approved' }, { $inc: { dealVersion: 1 } }, { session });
    if (!available.matchedCount) return fail(409, 'Tài liệu đã bị gỡ.');
    const place = input.pickup ? await models.pickupPlaces.findOne({ _id: input.pickup, region: userRegion(buyer), active: true }).session(session)
      || fail(404, 'Điểm hẹn không còn hoạt động trong khu vực.') : undefined;
    const [entry] = await models.deals.create([{ ...input, ...(place && { location: place.name + ' · ' + place.address, pickupKind: place.kind, pickupDemo: place.demo }), seller: seller.id, buyer: user.id, type: doc.type, price: doc.price, status: 'requested', qrRequired: true }], { session });
    return entry;
  });
}

export function updateDeal(userId: string, id: string, action: DealAction) {
  return mongoose.connection.transaction(async session => {
    const deal = await models.deals.findById(id).session(session);
    if (!deal || (deal.buyer !== userId && deal.seller !== userId)) return fail(404, 'Không tìm thấy giao dịch.');
    if (action === 'accept' && deal.status === 'requested' && deal.seller === userId) {
      await lockParticipants(deal.buyer!, deal.seller!, session, 'Không thể chốt lịch vì một tài khoản bị hạn chế hoặc đã khóa.');
      if (deal.type === 'points' && !await models.points.exists({ key: 'hold:' + deal.id }).session(session)) {
        await delta(deal.buyer!, 'hold:' + deal.id, -deal.price!, 'Giữ điểm khi chốt lịch', session);
      }
      deal.status = 'scheduled';
    } else if (action === 'cancel' && ['requested', ...handoffStates].includes(deal.status!)) {
      deal.status = 'cancelled';
      if (deal.type === 'points' && await models.points.exists({ key: 'hold:' + deal.id }).session(session)) {
        await delta(deal.buyer!, 'refund:' + deal.id, deal.price!, 'Hoàn điểm khi hủy', session);
      }
    } else if (action === 'confirm') {
      return fail(409, 'Hãy quét mã QR để xác nhận giao nhận.');
    } else return fail(409, 'Thao tác không phù hợp với trạng thái hiện tại.');
    await deal.save({ session });
    return deal;
  });
}

export const checkHandoffCode = z.string().trim().regex(/^[a-f0-9]{32}$/i).transform(code => code.toLowerCase());
export const hashHandoffCode = (code: string) => createHash('sha256').update(code).digest('hex');
export function newHandoffCode() {
  return { code: randomBytes(16).toString('hex'), expires: new Date(Date.now() + 5 * 60_000) };
}
export async function issueHandoff(userId: string, id: string) {
  const { code, expires } = newHandoffCode();
  const deal = await models.deals.findOneAndUpdate({ _id: id, seller: userId, status: { $in: handoffStates } },
    { $set: { qrHash: hashHandoffCode(code), qrExpires: expires, qrRequired: true } });
  if (!deal) return fail(409, 'Người giao chỉ có thể tạo mã sau khi đã chốt lịch.');
  return { code, expires };
}
export function scanHandoff(userId: string, id: string, code: string) {
  return mongoose.connection.transaction(async session => {
    const deal = await models.deals.findOne({ _id: id, buyer: userId }).select('+qrHash +qrExpires').session(session);
    if (!deal) return fail(404, 'Không tìm thấy giao dịch.');
    if (deal.status === 'completed' && deal.qrVerifiedAt) return deal;
    const now = new Date();
    if (!handoffStates.includes(deal.status!) || deal.qrHash !== hashHandoffCode(code) || !deal.qrExpires || deal.qrExpires <= now) {
      return fail(409, 'Mã QR không hợp lệ, đã hết hạn hoặc lịch hẹn chưa được chốt.');
    }
    deal.set({ status: 'completed', confirmations: [deal.seller, deal.buyer], qrVerifiedAt: now, qrHash: undefined, qrExpires: undefined });
    await rewardHandoff(deal, now, session);
    await deal.save({ session });
    return deal;
  });
}
