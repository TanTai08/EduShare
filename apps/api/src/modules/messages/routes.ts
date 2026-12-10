import { Router } from 'express';
import { z } from 'zod';
import { models } from '../../models.js';
import { auth, checkParticipation, requireStudent } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId, text } from '../../validation.js';
import { publicUser } from '../users/profile.js';

import { notify } from '../realtime/socket.js';

const router = Router();

router.get('/chat', async (req, res) => {
  const user = await auth(req);
  const messages = await models.messages.aggregate<{
    _id: string; lastMessage: { text: string; from: string; createdAt?: Date };
  }>([
    { $match: { $or: [{ from: user.id }, { to: user.id }] } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: { _id: { $cond: [{ $eq: ['$from', user.id] }, '$to', '$from'] },
      latest: { $first: { id: '$_id', text: { $substrCP: [{ $ifNull: ['$text', ''] }, 0, 180] }, from: '$from', createdAt: '$createdAt' } } } },
    { $sort: { 'latest.createdAt': -1, 'latest.id': -1 } },
    { $limit: 200 },
    { $project: { lastMessage: { text: '$latest.text', from: '$latest.from', createdAt: '$latest.createdAt' } } },
  ]);
  const people = await models.users.find({ _id: { $in: messages.map(message => message._id) } });
  const byId = new Map(people.map(person => [person.id, publicUser(person)]));
  res.json(messages.flatMap(({ _id, lastMessage }) => {
    const person = byId.get(_id);
    return person ? [{ ...person, lastMessage }] : [];
  }));
});
router.get('/chat/:id', async (req, res) => {
  const user = await auth(req);
  const id = objectId.parse(req.params.id);
  res.json((await models.messages.find({ $or: [{ from: user.id, to: id }, { from: id, to: user.id }] }).sort({ createdAt: -1 }).limit(100)).reverse());
});
router.post('/chat/:id', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const to = objectId.parse(req.params.id);
  if (to === user.id || !await models.users.exists({ _id: to })) return fail(404, 'Không tìm thấy người nhận.');
  const { text: message, doc } = z.object({ text: text(2000), doc: objectId.optional() }).parse(req.body);
  if (doc && !await models.docs.exists({ _id: doc, status: 'approved', owner: { $in: [user.id, to] } })) {
    return fail(404, 'Không tìm thấy tài liệu trong cuộc trò chuyện.');
  }
  const saved = await models.messages.create({ from: user.id, to, text: message, doc });
  notify(req, [user.id, to], 'chat:changed', saved.id);
  res.status(201).json(saved);
});

export default router;
