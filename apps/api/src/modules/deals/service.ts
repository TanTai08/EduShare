import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { pointsShareReward } from '../../../../../packages/contracts/index.js';
import { models } from '../../models.js';
import { fail } from '../../middlewares/errors.js';
import { delta } from '../points/service.js';
import { userRegion, type User } from '../users/profile.js';

export type DealAction = 'accept' | 'cancel' | 'confirm';

async function rewardHandoff(deal: InstanceType<typeof models.deals>, session: mongoose.ClientSession) {
  const exchange = deal.type === 'points';
  if (exchange) await delta(deal.seller!, 'payment:' + deal.id, deal.price!, 'Điểm đổi sách', session);
  await delta(deal.buyer!, 'reward:buyer:' + deal.id, 2, 'Giao nhận hoàn tất', session);
  await delta(deal.seller!, 'reward:seller:' + deal.id, exchange ? pointsShareReward : 5,
    exchange ? 'Thưởng chia sẻ bản in qua Đổi điểm' : 'Giao nhận hoàn tất', session);
}

export function createDeal(user: User, input: { doc: string; location: string; time: string; pickup?: string }) {
  return mongoose.connection.transaction(async session => {
    const doc = await models.docs.findOne({ _id: input.doc, status: 'approved' }).session(session) || fail(404, 'Không tìm thấy tài liệu.');
    if (doc.type === 'digital' || doc.owner === user.id) return fail(400, 'Tài liệu này không thể đặt hẹn.');
    if (doc.type === 'barter') return fail(400, 'Hãy gửi đề nghị trong mục Đổi sách 1-1.');
    const seller = await models.users.findById(doc.owner).session(session) || fail(404, 'Không tìm thấy người đăng.');
    if (seller.status === 'locked' || seller.status === 'restricted') return fail(403, 'Người đăng hiện không nhận lịch hẹn mới.');
    if (seller.role === 'admin') return fail(403, 'Bài của tài khoản quản trị không nhận đặt hẹn.');
    const buyer = await models.users.findById(user.id).session(session) || fail(404, 'Không tìm thấy hồ sơ người nhận.');
    if (!userRegion(buyer) || userRegion(seller) !== userRegion(buyer)) return fail(403, 'Chỉ giao nhận trong cùng khu vực.');
    // Serialize opening a deal with account status changes for either participant.
    const participants = await models.users.updateMany({ _id: { $in: [user.id, seller.id] }, status: { $nin: ['restricted', 'locked'] } },
      { $inc: { dealVersion: 1 } }, { session });
    if (participants.matchedCount !== 2) return fail(403, 'Một tài khoản hiện không thể tạo lịch hẹn.');
    if (await models.deals.exists({ doc: doc.id, status: 'completed' }).session(session)) return fail(409, 'Tài liệu đã được giao.');
    const available = await models.docs.updateOne({ _id: doc.id, status: 'approved' }, { $inc: { dealVersion: 1 } }, { session });
    if (!available.matchedCount) return fail(409, 'Tài liệu đã bị gỡ.');
    const place = input.pickup ? await models.pickupPlaces.findOne({ _id: input.pickup, region: userRegion(buyer), active: true }).session(session)
      || fail(404, 'Điểm hẹn không còn hoạt động trong khu vực.') : undefined;
    const [entry] = await models.deals.create([{ ...input, ...(place && { location: place.name + ' · ' + place.address }), seller: seller.id, buyer: user.id, type: doc.type, price: doc.price, status: 'requested', qrRequired: true }], { session });
    if (doc.type === 'points') await delta(user.id, 'hold:' + entry.id, -doc.price!, 'Giữ điểm nhận bản in', session);
    return entry;
  });
}

export function updateDeal(userId: string, id: string, action: DealAction) {
  return mongoose.connection.transaction(async session => {
    const deal = await models.deals.findById(id).session(session);
    if (!deal || (deal.buyer !== userId && deal.seller !== userId)) return fail(404, 'Không tìm thấy giao dịch.');
    if (action === 'accept' && deal.status === 'requested' && deal.seller === userId) {
      deal.status = 'scheduled';
    } else if (action === 'cancel' && ['requested', 'scheduled'].includes(deal.status!)) {
      deal.status = 'cancelled';
      if (deal.type === 'points') await delta(deal.buyer!, 'refund:' + deal.id, deal.price!, 'Hoàn điểm khi hủy', session);
    } else if (action === 'confirm' && ['scheduled', 'waiting', 'completed'].includes(deal.status!)) {
      if (deal.qrRequired && deal.status !== 'completed') return fail(409, 'Dùng mã QR trao tay để xác nhận giao nhận.');
      if (deal.confirmations.includes(userId)) return deal;
      deal.confirmations = [...deal.confirmations, userId];
      deal.status = deal.confirmations.length === 2 ? 'completed' : 'waiting';
      if (deal.status === 'completed') await rewardHandoff(deal, session);
    } else return fail(409, 'Thao tác không phù hợp với trạng thái hiện tại.');
    await deal.save({ session });
    return deal;
  });
}

const hash = (code: string) => createHash('sha256').update(code).digest('hex');
export async function issueHandoff(userId: string, id: string) {
  const code = randomBytes(16).toString('hex');
  const expires = new Date(Date.now() + 5 * 60 * 1000);
  const deal = await models.deals.findOneAndUpdate({ _id: id, seller: userId, qrRequired: true, status: 'scheduled' },
    { $set: { qrHash: hash(code), qrExpires: expires } });
  if (!deal) return fail(409, 'Người giao chỉ có thể tạo mã sau khi đã chốt lịch.');
  return { code, expires };
}
export function scanHandoff(userId: string, id: string, code: string) {
  return mongoose.connection.transaction(async session => {
    const deal = await models.deals.findOne({ _id: id, buyer: userId, qrRequired: true }).select('+qrHash +qrExpires').session(session);
    if (!deal) return fail(404, 'Không tìm thấy giao dịch.');
    if (deal.status === 'completed' && deal.qrVerifiedAt) return deal;
    if (deal.status !== 'scheduled' || deal.qrHash !== hash(code) || !deal.qrExpires || deal.qrExpires <= new Date()) {
      return fail(409, 'Mã QR không hợp lệ, đã hết hạn hoặc lịch hẹn chưa được chốt.');
    }
    deal.set({ status: 'completed', confirmations: [deal.seller, deal.buyer], qrVerifiedAt: new Date(), qrHash: undefined, qrExpires: undefined });
    await rewardHandoff(deal, session);
    await deal.save({ session });
    return deal;
  });
}
