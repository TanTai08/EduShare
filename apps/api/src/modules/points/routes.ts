// Tra cứu lịch sử EduPoints theo loại biến động và khoảng thời gian.
import { Router } from 'express';
import { models } from '../../models.js';
import { auth } from '../../middlewares/auth.js';

import { z } from 'zod';
import { olderThan } from '../history.js';
import { vietnamDayStart } from './service.js';

const router = Router();

router.get('/points', async (req, res) => {
  const user = await auth(req);
  const { kind, days } = z.object({ kind: z.enum(['credit','debit']).optional(), days: z.enum(['7','30']).optional() }).parse(req.query);
  const scope = { user: user.id };
  const prior = await olderThan(req.query.before, _id => models.points.findOne({ ...scope, _id }).select('createdAt'));
  const filter = {
    ...scope, ...prior,
    ...(kind && { amount: kind === 'credit' ? { $gt: 0 } : { $lt: 0 } }),
    ...(days && { createdAt: { $gte: new Date(vietnamDayStart().getTime() - (Number(days)-1)*86400000) } }),
  };
  const holds = await models.deals.find({ buyer: user.id, type: 'points', status: { $in: ['scheduled', 'waiting'] } }).select('_id');
  const held = await models.points.find({ key: { $in: holds.map(deal => 'hold:' + deal.id) }, user: user.id }).select('amount');
  res.json({ balance: user.points, held: held.reduce((sum, row) => sum - (row.amount || 0), 0), entries: await models.points.find(filter).sort({ createdAt: -1, _id: -1 }).limit(100) });
});

export default router;
