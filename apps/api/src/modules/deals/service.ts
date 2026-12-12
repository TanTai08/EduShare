import { parseAppointment, appointmentTimestamp } from '../../../../../packages/contracts/appointment.js';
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
    if (expired(input.time)) return fail(400, 'Hãy chọn giờ hẹn trong tương lai.');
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
    if (await models.deals.exists({ doc: doc.id, status: { $in: activeStates } }).session(session)) return fail(409, 'Sách đã có người đặt hẹn.');
    if (await models.deals.exists({ doc: doc.id, status: 'completed' }).session(session)) return fail(409, 'Tài liệu đã được giao.');
    const available = await models.docs.updateOne({ _id: doc.id, status: 'approved' }, { $inc: { dealVersion: 1 } }, { session });
    if (!available.matchedCount) return fail(409, 'Tài liệu đã bị gỡ.');
    const place = input.pickup ? await models.pickupPlaces.findOne({ _id: input.pickup, region: userRegion(buyer), active: true }).session(session)
      || fail(404, 'Điểm hẹn không còn hoạt động trong khu vực.') : undefined;
    const [entry] = await models.deals.create([{ ...input, ...(place && { location: place.name + ' · ' + place.address, pickupKind: place.kind, pickupDemo: place.demo }), seller: seller.id, buyer: user.id, type: doc.type, price: doc.price, status: 'requested', qrRequired: true }], { session });
    return entry;
  });
}

export const activeStates = ['requested', ...handoffStates];
type Deal = InstanceType<typeof models.deals>;

function expired(time?: string | null) {
  const date = parseAppointment(time || '');
  return !date || appointmentTimestamp(date) <= Date.now();
}

async function cancel(deal: Deal, session: mongoose.ClientSession, reason?: string) {
  const hold = deal.type === 'points' && await models.points.findOne({
    key: 'hold:' + deal.id, user: deal.buyer, amount: { $lt: 0 },
  }).session(session);
  if (hold && !await models.points.exists({ key: 'refund:' + deal.id }).session(session)) {
    await delta(deal.buyer!, 'refund:' + deal.id, -hold.amount!, 'Hoàn điểm khi hủy', session);
  }
  deal.set({ status: 'cancelled', cancellationReason: reason, proposedTime: undefined, proposedBy: undefined });
  // QR fields are excluded by default, so explicitly unset them even on a partial read.
  await models.deals.updateOne({ _id: deal._id }, { $unset: { qrHash: 1, qrExpires: 1 } }, { session });
  return deal.save({ session });
}

export async function cancelRemovedListing(doc: string, session: mongoose.ClientSession) {
  const deals = await models.deals.find({ doc, status: { $in: activeStates } }).session(session);
  for (const deal of deals) await cancel(deal, session, 'Bài đăng đã bị quản trị viên gỡ.');
  return deals;
}

// Only reconcile explicit removals. Never infer cancellation from a missing record.
export async function reconcileRemovedDeals() {
  const active = await models.deals.distinct('doc', { status: { $in: activeStates } });
  const ids = active.filter(id => id && mongoose.isObjectIdOrHexString(id));
  const removed = await models.docs.distinct('_id', { _id: { $in: ids }, status: 'removed' });
  for (const _id of removed) {
    await mongoose.connection.transaction(async session => {
      if (await models.docs.exists({ _id, status: 'removed' }).session(session)) {
        await cancelRemovedListing(String(_id), session);
      }
    });
  }
}

// Also handles appointments created before the expiry job existed.
export async function expireRequests() {
  const requests = models.deals.find({ status: 'requested' }).select('time').lean().cursor();
  for await (const request of requests) {
    if (!expired(request.time)) continue;
    await mongoose.connection.transaction(async session => {
      const deal = await models.deals.findOne({ _id: request._id, status: 'requested' }).session(session);
      if (deal && expired(deal.time)) await cancel(deal, session, 'Đã quá giờ hẹn trước khi chốt lịch.');
    });
  }
}

async function requireListing(deal: Deal, session: mongoose.ClientSession) {
  if (!await models.docs.exists({ _id: deal.doc, owner: deal.seller, status: 'approved' }).session(session)) {
    return fail(409, 'Bài đăng không còn khả dụng.');
  }
}

export function changeTime(userId: string, id: string, action: 'propose' | 'agree' | 'decline', time: string) {
  return mongoose.connection.transaction(async session => {
    const deal = await models.deals.findOne({ _id: id, status: { $in: handoffStates },
      $or: [{ buyer: userId }, { seller: userId }] }).session(session);
    if (!deal) return fail(409, 'Chỉ đổi giờ cho lịch đã chốt.');
    await requireListing(deal, session);
    if (action !== 'decline' && expired(time)) return fail(409, 'Hãy chọn giờ hẹn trong tương lai.');
    if (action === 'propose') {
      if (time === deal.time || (deal.proposedTime && !expired(deal.proposedTime))) {
        return fail(409, 'Giờ trùng lịch hiện tại hoặc còn đề xuất đang chờ.');
      }
      deal.set({ proposedTime: time, proposedBy: userId });
    } else {
      if (deal.proposedTime !== time || (action === 'agree' && deal.proposedBy === userId)) {
        return fail(409, 'Đề xuất không còn hợp lệ hoặc cần bên kia xác nhận.');
      }
      if (action === 'agree') {
        deal.time = time;
        await models.deals.updateOne({ _id: id }, { $unset: { qrHash: 1, qrExpires: 1 } }, { session });
      }
      deal.set({ proposedTime: undefined, proposedBy: undefined });
    }
    return deal.save({ session });
  });
}

export async function updateDeal(userId: string, id: string, action: DealAction) {
  const result = await mongoose.connection.transaction(async session => {
    const deal = await models.deals.findById(id).session(session);
    if (!deal || (deal.buyer !== userId && deal.seller !== userId)) return fail(404, 'Không tìm thấy giao dịch.');
    if (action === 'accept' && deal.status === 'requested' && deal.seller === userId) {
      if (expired(deal.time)) return cancel(deal, session, 'Đã quá giờ hẹn trước khi chốt lịch.');
      await requireListing(deal, session);
      await lockParticipants(deal.buyer!, deal.seller!, session, 'Không thể chốt lịch vì một tài khoản bị hạn chế hoặc đã khóa.');
      if (deal.type === 'points' && !await models.points.exists({ key: 'hold:' + deal.id }).session(session)) {
        await delta(deal.buyer!, 'hold:' + deal.id, -deal.price!, 'Giữ điểm khi chốt lịch', session);
      }
      deal.status = 'scheduled';
    } else if (action === 'cancel' && ['requested', ...handoffStates].includes(deal.status!)) {
      return cancel(deal, session);
    } else if (action === 'confirm') {
      return fail(409, 'Hãy quét mã QR để xác nhận giao nhận.');
    } else return fail(409, 'Thao tác không phù hợp với trạng thái hiện tại.');
    await deal.save({ session });
    return deal;
  });
  if (action === 'accept' && result.status === 'cancelled') return fail(409, result.cancellationReason!);
  return result;
}

export const checkHandoffCode = z.string().trim().regex(/^[a-f0-9]{32}$/i).transform(code => code.toLowerCase());
export const hashHandoffCode = (code: string) => createHash('sha256').update(code).digest('hex');
export function newHandoffCode() {
  return { code: randomBytes(16).toString('hex'), expires: new Date(Date.now() + 5 * 60_000) };
}
export async function issueHandoff(userId: string, id: string) {
  const { code, expires } = newHandoffCode();
  return mongoose.connection.transaction(async session => {
    const deal = await models.deals.findOneAndUpdate({ _id: id, seller: userId, status: { $in: handoffStates } },
      { $set: { qrHash: hashHandoffCode(code), qrExpires: expires, qrRequired: true } }, { session });
    if (!deal) return fail(409, 'Người giao chỉ có thể tạo mã sau khi đã chốt lịch.');
    await requireListing(deal, session);
    return { code, expires };
  });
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
    await requireListing(deal, session);
    deal.set({ status: 'completed', proposedTime: undefined, proposedBy: undefined, confirmations: [deal.seller, deal.buyer], qrVerifiedAt: now, qrHash: undefined, qrExpires: undefined });
    await rewardHandoff(deal, now, session);
    await deal.save({ session });
    return deal;
  });
}
