// Quản lý hội thoại, gửi tin nhắn, đánh dấu đã đọc và thông báo thay đổi.
import { Router } from 'express';
import { z } from 'zod';
import { models } from '../../models.js';
import { auth, checkParticipation, requireStudent } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId } from '../../validation.js';
import { publicUser } from '../users/profile.js';

import { notify } from '../realtime/socket.js';
import { chatUpload, prepareChatAttachment } from './attachment.js';

import { olderThan } from '../history.js';

const router = Router();

router.get('/chat', async (req, res) => {
  const user = await auth(req);
  const messages = await models.messages.aggregate<{
    _id: string; lastMessage: { text: string; from: string; createdAt?: Date };
  }>([
    { $match: { $or: [{ from: user.id }, { to: user.id }] } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: { _id: { $cond: [{ $eq: ['$from', user.id] }, '$to', '$from'] },
      latest: { $first: { id: '$_id', text: { $substrCP: [{ $cond: [
        { $ne: [{ $ifNull: ['$text', ''] }, ''] }, '$text',
        { $switch: { branches: [
          { case: { $eq: ['$attachment.kind', 'image'] }, then: 'Ảnh đính kèm' },
          { case: { $eq: ['$attachment.kind', 'file'] }, then: { $concat: ['Tệp: ', '$attachment.name'] } },
        ], default: '' } },
      ] }, 0, 180] }, from: '$from', createdAt: '$createdAt' } } } },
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
router.get('/chat/attachments/:id', async (req, res) => {
  const user = await auth(req);
  const message = await models.messages.findOne({
    _id: objectId.parse(req.params.id), $or: [{ from: user.id }, { to: user.id }],
  }).select('attachment +attachmentBytes');
  if (!message?.attachment || !message.attachmentBytes) return fail(404, 'Không tìm thấy tệp đính kèm.');
  const attachment = message.attachment;
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  if (attachment.kind === 'image') res.type(attachment.mime!);
  else res.attachment(attachment.name!).type('application/octet-stream');
  res.send(Buffer.from(message.attachmentBytes));
});
router.get('/chat/:id', async (req, res) => {
  const user = await auth(req);
  const id = objectId.parse(req.params.id);
  const scope = { $or: [{ from: user.id, to: id }, { from: id, to: user.id }] };
  const prior = await olderThan(req.query.before, _id => models.messages.findOne({ ...scope, _id }).select('createdAt'));
  res.json((await models.messages.find({ $and: [scope, prior] }).sort({ createdAt: -1, _id: -1 }).limit(100)).reverse());
});
// Only acknowledge messages through the last one rendered for this recipient.
router.post('/chat/:id/read', async (req, res) => {
  const user = await auth(req);
  const from = objectId.parse(req.params.id);
  const { through } = z.object({ through: objectId }).parse(req.body);
  const last = await models.messages.findOne({ _id: through, from, to: user.id }).select('createdAt');
  if (!last) return fail(404, 'Không tìm thấy tin nhắn.');
  await models.messages.updateMany({ to: user.id, from, unread: true,
    $or: [{ createdAt: { $lt: last.createdAt } }, { createdAt: last.createdAt, _id: { $lte: last._id } }],
  }, { $unset: { unread: 1 } }, { timestamps: false });
  res.sendStatus(204);
});

router.post('/chat/:id', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const to = objectId.parse(req.params.id);
  if (to === user.id || !await models.users.exists({ _id: to })) return fail(404, 'Không tìm thấy người nhận.');
  const { text: message, doc, attachment } = z.object({
    text: z.string().trim().max(2000).default(''), doc: objectId.optional(), attachment: chatUpload.optional(),
  }).refine(input => !!input.text || !!input.attachment, 'Nhập tin nhắn hoặc chọn tệp đính kèm.').parse(req.body);
  if (doc && !await models.docs.exists({ _id: doc, status: 'approved', owner: { $in: [user.id, to] } })) {
    return fail(404, 'Không tìm thấy tài liệu trong cuộc trò chuyện.');
  }
  const upload = attachment ? prepareChatAttachment(attachment) : undefined;
  const saved = await models.messages.create({ from: user.id, to, text: message, doc, unread: true, ...upload });
  notify(req, [user.id, to], 'chat:changed', saved.id);
  const { attachmentBytes: _bytes, ...data } = saved.toObject();
  res.status(201).json(data);
});

export default router;
