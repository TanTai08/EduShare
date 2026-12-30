// Tổng hợp thông báo kiểm duyệt, tin nhắn và giao dịch của người dùng.
import { visibleFeedback } from '../moderation/feedback.js';
import { Router } from 'express';
import { models } from '../../models.js';
import { activeStates } from '../deals/service.js';
import { auth } from '../../middlewares/auth.js';

const router = Router();

async function moderation(userId: string) {
  const documents = await models.docs.find({ owner: userId }).select('title');
  const byId = new Map(documents.map(doc => [doc.id, doc.title]));
  const entries = await models.moderationLog.find({ target: { $in: [...byId.keys()] }, $or: [{ kind: 'post' }, { kind: 'report', action: 'remove' }] })
    .sort({ createdAt: -1 }).limit(30).select('action target note createdAt');
  return entries.map(entry => ({ id: entry.id, documentId: entry.target, title: byId.get(entry.target!), action: entry.action, note: visibleFeedback(entry.note), createdAt: entry.createdAt }));
}

router.get('/notifications/moderation', async (req, res) => {
  const user = await auth(req);
  res.json(await moderation(user.id));
});

router.get('/notifications/summary', async (req, res) => {
  const user = await auth(req);
  const participant = { $or: [{ buyer: user.id }, { seller: user.id }] };
  // Match the first page of the notification centre without downloading book covers.
  const [messages, notices, active, closed] = await Promise.all([
    models.messages.countDocuments({ to: user.id, unread: true }),
    moderation(user.id),
    models.deals.find({ ...participant, status: { $in: activeStates } }).select('updatedAt').lean(),
    models.deals.find({ ...participant, status: { $in: ['cancelled', 'completed'] } })
      .sort({ updatedAt: -1, _id: -1 }).limit(75).select('updatedAt').lean(),
  ]);
  const ids = [...notices.map(n => n.id), ...active.concat(closed).map(d => String(d._id) + ':' + (d.updatedAt?.toISOString() ?? ''))];
  res.set('Cache-Control', 'private, no-store').json({ messages, ids });
});

export default router;
