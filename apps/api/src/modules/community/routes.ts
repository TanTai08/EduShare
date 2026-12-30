// Quản lý bài đăng cộng đồng, bình luận, cảm xúc và câu trả lời hay nhất.
import { publishedListingTypes } from '../../../../../packages/contracts/index.js';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { requireStudent, checkParticipation } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId, text } from '../../validation.js';
import { publicUser, userRegion } from '../users/profile.js';
import { delta } from '../points/service.js';

const router = Router();
const scopes = z.enum(['local', 'national']);
const topics = z.enum(['homework', 'books', 'pdf', 'courses']);
const reactions = z.enum(['like', 'helpful', 'thanks', 'insightful', 'haha', 'angry']);
type Viewer = Awaited<ReturnType<typeof requireStudent>>;

const withoutSampleLabel = (value?: string | null) => (value ?? '').replace(/^(?:\s*\[\s*mẫu\s*\]\s*)+/iu, '');

function area(user: Viewer, scope: 'local' | 'national') {
  return scope === 'local' ? { scope, region: userRegion(user) || fail(400, 'Hãy chọn khu vực trong hồ sơ.') } : { scope };
}
async function visiblePost(user: Viewer, id: string) {
  return await models.communityPosts.findOne({ _id: id, $or: [{ scope: 'national' }, { scope: 'local', region: userRegion(user) || null }] })
    || fail(404, 'Không tìm thấy bài viết.');
}
router.get('/community', async (req, res) => {
  const user = await requireStudent(req);
  const { scope, topic, q, view } = z.object({ view: z.enum(['all','mine','saved']).default('all'), q: z.string().trim().max(100).optional(), scope: scopes.default('local'), topic: topics.optional() }).parse(req.query);
  const search = q && new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu');
  const saved = new Set(user.savedPosts);
  const selected = view === 'mine' ? { author: user.id } : view === 'saved' ? { _id: { $in: [...saved] } } : {};
  const posts = await models.communityPosts.find({ ...area(user, scope), ...selected, ...(search && { body: search }), ...(topic && { topic }) })
    .sort({ createdAt: -1, _id: -1 }).limit(30);
  const ids = posts.map(item => item.id);
  const [people, votes, comments] = await Promise.all([
    models.users.find({ _id: { $in: posts.filter(item => !item.anonymous).map(item => item.author) } }),
    models.communityReactions.aggregate<{ _id: { post: string; kind: string }; count: number; mine: number }>([
      { $match: { post: { $in: ids } } },
      { $group: { _id: { post: '$post', kind: '$kind' }, count: { $sum: 1 },
        mine: { $max: { $cond: [{ $eq: ['$user', user.id] }, 1, 0] } } } },
    ]),
    models.communityComments.aggregate<{ _id: string; count: number }>([
      { $match: { post: { $in: ids } } }, { $group: { _id: '$post', count: { $sum: 1 } } },
    ]),
  ]);
  const users = new Map(people.map(person => [person.id, publicUser(person)]));
  const counts = new Map(comments.map(item => [item._id, item.count]));
  res.json(posts.map(post => ({
    id: post.id, saved: saved.has(post.id), body: withoutSampleLabel(post.body), topic: post.topic, scope: post.scope, region: post.region, best: post.best,
    author: post.anonymous ? null : users.get(post.author ?? ''), mine: post.author === user.id, createdAt: post.createdAt,
    comments: counts.get(post.id) || 0,
    reactions: votes.filter(vote => vote._id.post === post.id).map(vote => ({ kind: vote._id.kind, count: vote.count, mine: !!vote.mine })),
  })));
});
router.post('/community/:id/save', async (req, res) => {
  const user = await requireStudent(req);
  const id = objectId.parse(req.params.id);
  const { saved } = z.object({ saved: z.boolean() }).parse(req.body);
  await visiblePost(user, id);
  await models.users.updateOne({ _id: user.id }, saved ? { $addToSet: { savedPosts: id } } : { $pull: { savedPosts: id } });
  res.json({ saved });
});
router.post('/community', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const input = z.object({ scope: scopes, topic: topics, body: text(1800), anonymous: z.boolean().default(false) }).parse(req.body);
  const post = await models.communityPosts.create({ ...input, ...area(user, input.scope), author: user.id });
  res.status(201).json({ id: post.id });
});
router.put('/community/:id/reaction', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const post = await visiblePost(user, objectId.parse(req.params.id));
  const { kind } = z.object({ kind: reactions.nullable() }).parse(req.body);
  const filter = { post: post.id, user: user.id };
  if (kind) await models.communityReactions.updateOne(filter, { $set: { kind } }, { upsert: true });
  else await models.communityReactions.deleteOne(filter);
  res.sendStatus(204);
});
router.get('/community/:id/comments', async (req, res) => {
  const user = await requireStudent(req);
  const post = await visiblePost(user, objectId.parse(req.params.id));
  const before = objectId.optional().parse(req.query.before);
  const limit = z.coerce.number().int().min(1).max(150).default(150).parse(req.query.limit);
  const rows = (await models.communityComments.find({ post: post.id, ...(before && { _id: { $lt: before } }) })
    .sort({ _id: -1 }).limit(limit)).reverse();
  const [people, docs] = await Promise.all([
    models.users.find({ _id: { $in: rows.map(item => item.author) } }),
    models.docs.find({ _id: { $in: rows.flatMap(item => item.doc ? [item.doc] : []) }, status: 'approved' }).select('title type subject category price hasPdfThumbnail pdfPageCount'),
  ]);
  const users = new Map(people.map(person => [person.id, publicUser(person)]));
  const documents = new Map(docs.map(item => [item.id, {
    id: item.id, title: withoutSampleLabel(item.title), type: item.type, subject: item.subject, category: item.category,
    price: item.price, hasPdfThumbnail: item.hasPdfThumbnail, pdfPageCount: item.pdfPageCount,
  }]));
  res.json(rows.map(item => ({ id: item.id, author: item.author === post.author && post.anonymous ? null : users.get(item.author ?? ''),
    parent: item.parent, body: withoutSampleLabel(item.body), createdAt: item.createdAt, mine: item.author === user.id, best: post.best === item.id, doc: documents.get(item.doc ?? '') })));
});
router.post('/community/:id/comments', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const post = await visiblePost(user, objectId.parse(req.params.id));
  const input = z.object({ body: text(1200), parent: objectId.optional(), doc: objectId.optional() }).parse(req.body);
  if (input.parent && !await models.communityComments.exists({ _id: input.parent, post: post.id })) return fail(404, 'Không tìm thấy bình luận gốc.');
  if (input.doc && !await models.docs.exists({ _id: input.doc, status: 'approved', type: { $in: publishedListingTypes } })) return fail(404, 'Không tìm thấy tài liệu đã duyệt.');
  const saved = await models.communityComments.create({ ...input, post: post.id, author: user.id });
  res.status(201).json({ id: saved.id });
});
router.post('/community/:id/best', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const id = objectId.parse(req.params.id);
  const { comment } = z.object({ comment: objectId }).parse(req.body);
  await mongoose.connection.transaction(async session => {
    const reply = await models.communityComments.findOne({ _id: comment, post: id, author: { $ne: user.id } }).session(session)
      || fail(404, 'Không tìm thấy bình luận của thành viên khác.');
    const post = await models.communityPosts.findOneAndUpdate({ _id: id, author: user.id, best: { $exists: false } },
      { $set: { best: reply.id } }, { session }) || fail(409, 'Chỉ chủ bài viết có thể ghim một câu trả lời.');
    await delta(reply.author!, 'community-best:' + post.id, 5, 'Câu trả lời được ghim', session);
  });
  res.sendStatus(204);
});
export default router;
