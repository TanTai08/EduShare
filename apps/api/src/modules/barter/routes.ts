import { createHash } from 'node:crypto';
import { Router } from 'express';
import { barterListingTypes, bookListingCategory } from '../../../../../packages/contracts/index.js';
import mongoose from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { requireStudent, checkParticipation } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId, text } from '../../validation.js';
import { schoolIdsInRegion } from '../academic/catalog.js';
import { publicUser, userRegion } from '../users/profile.js';
import { checkHandoffCode, hashHandoffCode, newHandoffCode } from '../deals/service.js';
import { delta } from '../points/service.js';
import { normalize } from '../study/content.js';
import { listingCategoryExpression } from '../documents/service.js';

const router = Router();
const words = (input: string) => new Set((normalize(input).match(/[a-z0-9]+/g) ?? []).filter(word => word.length > 1));
function score(wanted: string, title: string) {
  const query = words(wanted);
  const book = words(title);
  return query.size ? Math.round([...query].filter(word => book.has(word)).length * 100 / query.size) : 0;
}
const preferencesOf = (entry?: { want?: string | null; wants?: string[] } | null) =>
  entry?.wants?.length ? entry.wants : entry?.want ? [entry.want] : [];
const bestScore = (wants: string[], title: string) => wants.reduce((best, term) => Math.max(best, score(term, title)), 0);
router.put('/barter', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const input = z.union([z.object({ have: objectId, wants: z.array(text(130)).max(8) }),
    z.object({ have: objectId, want: text(130) })]).parse(req.body);
  const unique = new Map(preferencesOf(input).map(want => [normalize(want), want]));
  const wants = [...unique.values()];
  if (!await models.docs.exists({ _id: input.have, owner: user.id, type: { $in: barterListingTypes }, status: 'approved', $expr: { $eq: [listingCategoryExpression, bookListingCategory] } })) {
    return fail(404, 'Hãy chọn sách in đã duyệt của bạn.');
  }
  await models.swapPreferences.updateOne({ user: user.id }, {
    $set: { have: input.have, wants, ...(wants[0] && { want: wants[0] }) },
    ...(!wants.length && { $unset: { want: 1 } }),
  }, { upsert: true });
  res.sendStatus(204);
});
router.get('/barter', async (req, res) => {
  const user = await requireStudent(req);
  const region = userRegion(user) || fail(400, 'Hãy cập nhật khu vực trong hồ sơ.');
  const members = await models.users.find({
    role: { $ne: 'admin' }, status: { $nin: ['locked', 'restricted'] },
    $or: [{ region }, { region: { $exists: false }, schoolId: { $in: schoolIdsInRegion(region) } }],
  }).select('name schoolId region customSchool avatar');
  const people = new Map(members.map(member => [member.id, publicUser(member)]));
  const own = await models.swapPreferences.findOne({ user: user.id });
  const preferences = await models.swapPreferences.find({ user: { $in: [...people.keys()], $ne: user.id } }).sort({ _id: -1 }).limit(120);
  const ids = [own?.have, ...preferences.map(item => item.have)].filter(Boolean);
  const [books, reserved] = await Promise.all([
    models.docs.find({ _id: { $in: ids }, status: 'approved', type: { $in: barterListingTypes }, $expr: { $eq: [listingCategoryExpression, bookListingCategory] } }).select('title owner price type'),
    models.deals.distinct('doc', { doc: { $in: ids }, status: { $in: ['requested', 'scheduled', 'waiting', 'completed'] } }),
  ]);
  const byId = new Map(books.filter(book => !reserved.includes(book.id)).map(book => [book.id, book]));
  const ownBook = byId.get(own?.have ?? '');
  const wants = preferencesOf(own);
  if (!own || !wants.length || !ownBook?.title) { res.json({ have: own?.have, want: wants[0], wants, matches: [] }); return; }
  const candidates = preferences.flatMap(item => {
    const book = byId.get(item.have ?? '');
    const person = people.get(item.user ?? '');
    const desired = preferencesOf(item);
    return desired.length && book?.title && person && book.owner === person.id ? [{ desired, book, title: book.title, person }] : [];
  });
  const direct = candidates.flatMap(candidate => {
    const scores = [bestScore(wants, candidate.title), bestScore(candidate.desired, ownBook.title!)];
    if (scores.some(value => value < 65)) return [];
    return [{ score: Math.round((scores[0] + scores[1]) / 2), members: [candidate.person], books: [candidate.title],
      difference: ownBook.type === 'barter' || candidate.book.type === 'barter' ? 0 : worth(candidate.book) - worth(ownBook) }];
  });
  const loops = candidates.flatMap(giver => {
    const first = bestScore(wants, giver.title);
    if (first < 65 || ownBook.type === 'barter' || giver.book.type === 'barter') return [];
    return candidates.flatMap(receiver => {
      if (giver.person.id === receiver.person.id || receiver.book.type === 'barter') return [];
      const other = [bestScore(receiver.desired, ownBook.title!), bestScore(giver.desired, receiver.title)];
      return other.some(value => value < 65) ? [] : [{ score: Math.round((first + other[0] + other[1]) / 3),
        members: [receiver.person, giver.person], books: [ownBook.title, receiver.title, giver.title] }];
    });
  });
  const highest = <T extends { score: number }>(rows: T[]) => rows.sort((a, b) => b.score - a.score).slice(0, 12);
  res.json({ have: own.have, want: wants[0], wants, matches: [...highest(direct), ...highest(loops)] });
});
const states = ['requested', 'scheduled', 'waiting', 'completed'];
const worth = (book: { type?: string | null; price?: number | null }) =>
  book.type === 'points' ? book.price ?? 0 : Math.round((book.price ?? 0) / 1000);

router.get('/barter/offers', async (req, res) => {
  const user = await requireStudent(req);
  const offers = await models.swapOffers.find({ members: user.id }).sort({ _id: -1 }).limit(30);
  const people = await models.users.find({ _id: { $in: offers.flatMap(item => item.members) } });
  const names = new Map(people.map(member => [member.id, publicUser(member)]));
  res.json(offers.map(item => ({ ...item.toObject(), people: item.members.map(id => names.get(id)).filter(Boolean) })));
});
router.post('/barter/offers', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const { partners } = z.object({ partners: z.array(objectId).min(1).max(2) }).parse(req.body);
  const members = [user.id, ...partners];
  if (new Set(members).size !== members.length) return fail(400, 'Mỗi người chỉ được xuất hiện một lần trong đề nghị đổi.');
  const region = userRegion(user) || fail(400, 'Hãy cập nhật khu vực trong hồ sơ.');
  const users = await models.users.find({ _id: { $in: members }, role: { $ne: 'admin' }, status: { $nin: ['restricted', 'locked'] } });
  if (users.length !== members.length || users.some(person => userRegion(person) !== region)) return fail(403, 'Chỉ đổi sách với sinh viên cùng khu vực.');
  const preferences = await models.swapPreferences.find({ user: { $in: members } });
  const byUser = new Map(preferences.map(item => [item.user, item]));
  const docs = await models.docs.find({ _id: { $in: preferences.map(item => item.have) }, type: { $in: barterListingTypes }, status: 'approved', $expr: { $eq: [listingCategoryExpression, bookListingCategory] } });
  const byId = new Map(docs.map(item => [item.id, item]));
  const books = members.map((owner, index) => {
    const receiver = members[(index + 1) % members.length];
    const book = byId.get(byUser.get(owner)?.have ?? '');
    const wants = preferencesOf(byUser.get(receiver));
    if (!book?.title || book.owner !== owner || bestScore(wants, book.title) < 65) return fail(409, 'Nhu cầu hoặc sách đã thay đổi. Hãy tìm lại đối tác.');
    if (members.length > 2 && book.type === 'barter') return fail(409, 'Sách này chỉ hỗ trợ đổi 1-1.');
    return { doc: book.id, owner, receiver, title: book.title, value: worth(book), directOnly: book.type === 'barter' };
  });
  if (await models.deals.exists({ doc: { $in: books.map(book => book.doc) }, status: { $in: states } })) return fail(409, 'Một sách đã có người giữ chỗ.');
  const swapBooks = books.some(book => book.directOnly) ? books.map(book => ({ ...book, value: 0 })) : books;
  const activeKey = createHash('sha256').update(books.map(book => book.doc + ':' + book.receiver).sort().join('|')).digest('hex');
  const offer = await models.swapOffers.findOneAndUpdate({ activeKey }, { $setOnInsert: {
    activeKey, region, members, books: swapBooks, accepted: [user.id], verified: [], status: 'proposed',
  } }, { upsert: true, new: true }).catch(async error => {
    if ((error as { code?: number }).code !== 11000) throw error;
    return models.swapOffers.findOne({ activeKey }).orFail();
  });
  res.status(201).json({ id: offer.id });
});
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
