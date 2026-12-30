// Xử lý đề nghị đổi sách cũ và hướng dẫn dùng EduPoints cho giao dịch mới.
import { Router } from 'express';
import { barterListingTypes } from '../../../../../packages/contracts/index.js';
import mongoose from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { requireStudent, checkParticipation } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId } from '../../validation.js';
import { publicUser, userRegion } from '../users/profile.js';
import { checkHandoffCode, hashHandoffCode, newHandoffCode } from '../deals/service.js';
import { delta } from '../points/service.js';

const router = Router();
router.get('/barter/offers', async (req, res) => {
  const user = await requireStudent(req);
  const offers = await models.swapOffers.find({ members: user.id }).sort({ _id: -1 }).limit(30);
  const people = await models.users.find({ _id: { $in: offers.flatMap(item => item.members) } });
  const names = new Map(people.map(member => [member.id, publicUser(member)]));
  res.json(offers.map(item => ({ ...item.toObject(), people: item.members.map(id => names.get(id)).filter(Boolean) })));
});
router.post('/barter/offers', async (req) => {
  await requireStudent(req);
  return fail(409, 'Hãy dùng mục Đổi điểm để nhận tài liệu giấy.');
});

const states = ['requested', 'scheduled', 'waiting', 'completed'];

router.post('/barter/offers/:id/qr', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const id = objectId.parse(req.params.id);
  const { code, expires } = newHandoffCode();
  await mongoose.connection.transaction(async session => {
    const offer = await models.swapOffers.findOne({ _id: id, status: 'agreed', members: user.id })
      .select('+handoffCodes').session(session) || fail(409, 'Cần chốt đổi sách trước khi tạo mã QR.');
    const outgoing = offer.books.find(book => book.owner === user.id);
    if (!outgoing) return fail(409, 'Không tìm thấy sách cần giao.');
    if (offer.qrMode && offer.verified.includes(outgoing.receiver!)) return fail(409, 'Sách này đã được xác nhận bằng QR.');
    offer.handoffCodes.pull({ owner: user.id });
    offer.handoffCodes.push({ owner: user.id, hash: hashHandoffCode(code), expires });
    await offer.save({ session });
  });
  res.json({ code, expires });
});

router.post('/barter/offers/:id', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const id = objectId.parse(req.params.id);
  const { action, code } = z.object({ action: z.enum(['accept', 'cancel', 'confirm', 'scan']), code: checkHandoffCode.optional() }).parse(req.body);
  if (action === 'confirm') return fail(409, 'Hãy quét mã QR để xác nhận giao nhận.');
  if (action === 'scan' && !code) return fail(400, 'Cần mã QR để xác nhận giao nhận.');
  const offer = await mongoose.connection.transaction(async session => {
    const item = await models.swapOffers.findOne({ _id: id, members: user.id }).select('+activeKey +handoffCodes').session(session) || fail(404, 'Không tìm thấy đề nghị đổi sách.');
    if (action === 'scan' && item.status === 'completed' && item.qrMode) return item;
    if (!['proposed', 'agreed'].includes(item.status ?? '')) return fail(409, 'Đề nghị này đã đóng.');
    if (action === 'cancel') {
      item.status = 'cancelled';
      item.set('activeKey', undefined);
    }
    else if (action === 'accept') {
      if (!item.accepted.includes(user.id)) item.accepted.push(user.id);
      if (item.accepted.length === item.members.length) item.status = 'agreed';
    } else {
      if (item.status !== 'agreed') return fail(409, 'Cần mọi thành viên đồng ý trước khi trao sách.');
      if (!item.qrMode) {
        item.qrMode = true;
        item.verified = [];
      }
      if (item.verified.includes(user.id)) return item;
      const incoming = item.books.find(book => book.receiver === user.id);
      const credential = item.handoffCodes.find(entry => entry.owner === incoming?.owner);
      const now = new Date();
      if (!credential?.expires || credential.expires <= now || credential.hash !== hashHandoffCode(code!)) {
        return fail(409, 'Mã QR không hợp lệ hoặc đã hết hạn.');
      }
      item.handoffCodes.pull({ owner: credential.owner });
      item.verified.push(user.id);
      if (item.verified.length === item.members.length) {
        const members = await models.users.find({ _id: { $in: item.members }, status: { $nin: ['restricted', 'locked'] } }).session(session);
        if (members.length !== item.members.length || members.some(person => userRegion(person) !== item.region)) {
          return fail(409, 'Hồ sơ thành viên không còn đủ điều kiện đổi nội vùng.');
        }
        await models.users.updateMany({ _id: { $in: item.members } }, { $inc: { dealVersion: 1 } }, { session });
        const balances = new Map<string, number>();
        for (const book of item.books) {
          const doc = await models.docs.findOneAndUpdate({ _id: book.doc, owner: book.owner, status: 'approved', type: { $in: barterListingTypes } },
            { $inc: { dealVersion: 1 } }, { session });
          if (doc?.type === 'barter' && item.members.length > 2) return fail(409, 'Sách này chỉ hỗ trợ đổi 1-1.');
          if (!doc || await models.deals.exists({ doc: book.doc, status: { $in: states } }).session(session)) return fail(409, 'Một sách không còn sẵn sàng.');
          balances.set(book.owner!, (balances.get(book.owner!) ?? 0) + book.value!);
          balances.set(book.receiver!, (balances.get(book.receiver!) ?? 0) - book.value!);
          await models.deals.create([{ doc: book.doc, buyer: book.receiver, seller: book.owner, type: 'barter', price: 0,
            location: 'Đổi sách nội vùng', status: 'completed', qrRequired: true, qrVerifiedAt: now, confirmations: [book.owner, book.receiver] }], { session });
        }
        for (const [member, amount] of balances) if (amount) await delta(member, 'barter:' + item.id + ':' + member, amount, 'Bù điểm đổi sách', session);
        item.status = 'completed';
        item.set('activeKey', undefined);
      }
    }
    await item.save({ session });
    return item;
  });
  res.json({ id: offer.id, status: offer.status });
});
export default router;
