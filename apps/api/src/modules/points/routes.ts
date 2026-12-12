import { Router } from 'express';
import { models } from '../../models.js';
import { auth } from '../../middlewares/auth.js';

const router = Router();

router.get('/points', async (req, res) => {
  const user = await auth(req);
  const holds = await models.deals.find({ buyer: user.id, type: 'points', status: { $in: ['scheduled', 'waiting'] } }).select('_id');
  const held = await models.points.find({ key: { $in: holds.map(deal => 'hold:' + deal.id) }, user: user.id }).select('amount');
  res.json({ balance: user.points, held: held.reduce((sum, row) => sum - (row.amount || 0), 0), entries: await models.points.find({ user: user.id }).sort({ createdAt: -1 }).limit(100) });
});

export default router;
