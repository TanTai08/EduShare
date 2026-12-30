// Cung cấp API xem và cập nhật thông tin người dùng.
import { Router } from 'express';
import { z } from 'zod';
import { models } from '../../models.js';
import { auth } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { image, objectId, text } from '../../validation.js';
import { educationSchema, validateEducation } from '../academic/selection.js';
import { findAvailableDocuments, serializeBatch } from '../documents/service.js';
import { privateUser, publicUser } from './profile.js';

const router = Router();

router.get('/me', async (req, res) => res.json(privateUser(await auth(req))));
router.patch('/me', async (req, res) => {
  const user = await auth(req);
  const { education, ...details } = z.object({
    name: text(90).optional(), avatar: image.optional(), education: educationSchema.optional(),
  }).parse(req.body);
  if (education && user.role === 'admin') return fail(403, 'Hồ sơ quản trị không có thông tin ngành học.');
  user.set(details);
  if (education) user.set(validateEducation(education));
  await user.save();
  res.json(privateUser(user));
});
async function reviewStats(id: string) {
  const [stats] = await models.reviews.aggregate<{ rating: number; reviewCount: number }>([
    { $match: { to: id } },
    { $group: { _id: null, rating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
    { $project: { _id: 0 } },
  ]);
  return stats ?? { reviewCount: 0 };
}

function completedHandoffs(id: string) {
  return models.deals.countDocuments({ seller: id, status: 'completed', qrVerifiedAt: { $exists: true } });
}

router.get('/users/:id/reputation', async (req, res) => {
  const id = objectId.parse(req.params.id);
  if (!await models.users.exists({ _id: id })) return fail(404, 'Không tìm thấy hồ sơ.');
  const [stats, qrDeals] = await Promise.all([reviewStats(id), completedHandoffs(id)]);
  res.json({ ...stats, qrDeals });
});

router.get('/users/:id', async (req, res) => {
  const id = objectId.parse(req.params.id);
  const user = await models.users.findById(id) || fail(404, 'Không tìm thấy hồ sơ.');
  const [reviews, stats, qrDeals, pdfs, available, messages] = await Promise.all([
    models.reviews.find({ to: id }).sort({ createdAt: -1 }).limit(30),
    reviewStats(id),
    completedHandoffs(id),
    models.docs.countDocuments({ owner: id, type: 'digital', status: 'approved' }),
    findAvailableDocuments({ owner: id, status: 'approved' }, 31),
    models.messages.find({ $or: [{ from: id }, { to: id }] }).sort({ _id: -1 }).limit(500).select('from to createdAt'),
  ]);
  const [deals, authors, books] = await Promise.all([
    models.deals.find({ _id: { $in: reviews.map(item => item.deal) } }).select('doc qrVerifiedAt'),
    models.users.find({ _id: { $in: reviews.map(item => item.from) } }).select('name schoolId customSchool'),
    serializeBatch(available.slice(0, 30).map(item => models.docs.hydrate(item))),
  ]);
  const docs = await models.docs.find({ _id: { $in: deals.map(item => item.doc) } }).select('title');
  const titles = new Map(docs.map(item => [item.id, item.title]));
  const byDeal = new Map(deals.map(item => [item.id, item]));
  const byAuthor = new Map(authors.map(author => {
    const { name, school } = publicUser(author);
    return [author.id, { name, school }];
  }));
  const received = new Map<string, number>();
  const durations: number[] = [];
  for (const message of messages.reverse()) {
    if (message.to === id && message.from && !received.has(message.from)) received.set(message.from, message.createdAt.getTime());
    if (message.from === id && message.to && received.has(message.to)) {
      durations.push(message.createdAt.getTime() - received.get(message.to)!);
      received.delete(message.to);
    }
  }
  const conversations = received.size + durations.length;
  res.json({ ...publicUser(user), major: privateUser(user).major, joinedAt: user.createdAt, ...stats, qrDeals, pdfs,
    replyRate: conversations ? Math.round(durations.length * 100 / conversations) : undefined,
    replyMinutes: durations.length ? Math.round(durations.reduce((total, duration) => total + duration, 0) / durations.length / 60000) : undefined,
    books, moreBooks: available.length > books.length,
    reviews: reviews.map(item => {
      const deal = byDeal.get(item.deal ?? '');
      return { ...item.toObject(), book: titles.get(deal?.doc ?? ''), verified: !!deal?.qrVerifiedAt,
        author: byAuthor.get(item.from ?? '') };
    }),
  });
});

export default router;
