// Tra cứu giao dịch, xử lý tranh chấp và đối soát sổ EduPoints.
import { dateWindow } from './dateWindow.js';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAdmin } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { models } from '../../models.js';
import { objectId } from '../../validation.js';

export const operations = Router();
const paging = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  q: z.string().trim().max(130).default(''),
};
const escape = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu');
const actionKeys = ['hold', 'refund', 'payment', 'reward:buyer', 'reward:seller'];
async function people(ids: unknown[]) {
  const users = await models.users.find({ _id: { $in: ids.filter(mongoose.isObjectIdOrHexString) } }).select('name');
  return new Map(users.map((u) => [u.id, u.name]));
}
async function searchPeople(q: string) {
  if (!q) return [];
  return (
    await models.users.distinct('_id', {
      $or: [{ name: escape(q) }, { email: escape(q) }, ...(mongoose.isObjectIdOrHexString(q) ? [{ _id: q }] : [])],
    })
  ).map(String);
}

operations.get('/admin/transactions', async (req, res) => {
  await requireAdmin(req);
  const { page, limit, q, status } = z
    .object({ ...paging, status: z.enum(['all', 'live', 'completed', 'cancelled', 'disputed']).default('all') })
    .parse(req.query);
  const disputes = await models.disputes.find({ open: true }).distinct('_id');
  const ids = await searchPeople(q);
  const docs = q ? (await models.docs.distinct('_id', { title: escape(q) })).map(String) : [];
  const active = { status: { $in: ['requested', 'scheduled', 'waiting'] } };
  const {days,from,to}=dateWindow(req.query);
  const window=days?{createdAt:{$gte:from,$lt:to}}:{};
  const filter = {
    ...window,
    ...(status === 'disputed'
      ? { _id: { $in: disputes } }
      : status === 'live'
        ? active
        : status === 'all'
          ? {}
          : { status }),
    ...(q
      ? {
          $or: [
            { seller: { $in: ids } },
            { buyer: { $in: ids } },
            { doc: { $in: docs } },
            { location: escape(q) },
            { $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: escape(q) } } },
          ],
        }
      : {}),
  };
  const [list, total, all, live, completed, disputed] = await Promise.all([
    models.deals
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('buyer seller doc status price type location time qrVerifiedAt createdAt cancellationReason')
      .lean(),
    models.deals.countDocuments(filter),
    models.deals.countDocuments(window),
    models.deals.countDocuments({...window,...active}),
    models.deals.countDocuments({ ...window,status: 'completed' }),
    models.deals.countDocuments({...window,_id:{$in:disputes}}),
  ]);
  const names = await people(list.flatMap((d) => [d.buyer, d.seller]));
  const titles = await models.docs
    .find({ _id: { $in: list.map((d) => d.doc).filter(mongoose.isObjectIdOrHexString) } })
    .select('title');
  const rows = list.map((d) => ({
    ...d,
    id: String(d._id),
    sellerName: names.get(d.seller!),
    buyerName: names.get(d.buyer!),
    title: titles.find((t) => t.id === d.doc)?.title,
    disputed: disputes.includes(String(d._id)),
  }));
  res.json({ total, rows, counts: { all, live, completed, disputed } });
});

operations.get('/admin/transactions/:id', async (req, res) => {
  await requireAdmin(req);
  const id = objectId.parse(req.params.id);
  const deal =
    (await models.deals.findById(id).select('doc status time location qrVerifiedAt cancellationReason')) ||
    fail(404, 'Không tìm thấy giao dịch.');
  const [entries, history, dispute, reports] = await Promise.all([
    models.points
      .find({ key: { $in: actionKeys.map((prefix) => prefix + ':' + id) } })
      .sort({ createdAt: 1 })
      .select('key amount reason createdAt'),
    models.moderationLog.find({ target: id, kind: 'dispute' }).sort({ createdAt: -1 }).limit(30),
    models.disputes.findById(id),
    models.reports.find({ doc: deal.doc }).select('reason status').limit(10),
  ]);
  const names = await people(history.map((n) => n.actor));
  res.json({
    deal,
    entries,
    reports,
    history: history.map((n) => ({ ...n.toObject(), name: names.get(n.actor!) })),
    open: !!dispute?.open,
    version: dispute?.version || 0,
  });
});

operations.post('/admin/transactions/:id/dispute', async (req, res) => {
  const user = await requireAdmin(req);
  const id = objectId.parse(req.params.id);
  const { action, note, version } = z
    .object({
      action: z.enum(['open', 'note', 'resolve']),
      note: z.string().trim().min(1).max(500),
      version: z.number().int().min(0),
    })
    .parse(req.body);
  if (!(await models.deals.exists({ _id: id }))) fail(404, 'Không tìm thấy giao dịch.');
  await mongoose.connection.transaction(async (session) => {
    const row = await models.disputes.findById(id).session(session);
    if ((row?.version || 0) !== version || !!row?.open === (action === 'open'))
      fail(409, 'Trạng thái đã thay đổi. Hãy tải lại.');
    await models.disputes.updateOne(
      { _id: id },
      { open: action !== 'resolve', version: version + 1 },
      { session, upsert: true },
    );
    await models.moderationLog.create([{ kind: 'dispute', actor: user.id, action, target: id, note }], { session });
  });
  res.json({ ok: true });
});

const sumIf = (test: object) => ({ $sum: { $cond: [test, '$amount', 0] } });
const prefix = (regex: string) => ({ $regexMatch: { input: { $ifNull: ['$key', ''] }, regex } });
operations.get('/admin/ledger', async (req, res) => {
  await requireAdmin(req);
  const { q, page, limit, status } = z
    .object({ ...paging, status: z.enum(['all', 'hold', 'refund', 'payment', 'reward', 'document']).default('all') })
    .parse(req.query);
  const users = await searchPeople(q);
  const {days,from,to}=dateWindow(req.query);
  const window=days?{createdAt:{$gte:from,$lt:to}}:{};
  const filter = {
    ...window,
    ...(status !== 'all' ? { key: new RegExp('^' + status + ':') } : {}),
    ...(q ? { $or: [{ user: { $in: users } }, { reason: escape(q) }, { key: escape(q) }] } : {}),
  };
  const [list, total, metrics, duplicates] = await Promise.all([
    models.points
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    models.points.countDocuments(filter),
    models.points.aggregate([
      {
        $group: {
          _id: null,
          issued: sumIf({ $and: [{ $gt: ['$amount', 0] }, { $not: [prefix('^(refund|payment|barter):')] }] }),
          held: sumIf(prefix('^hold:')),
          refunded: sumIf(prefix('^refund:')),
          paid: sumIf(prefix('^payment:')),
        },
      },
    ]),
    // The unique ledger key prevents replay. Also check legacy entries with differing keys for one reward.
    models.points.aggregate([
      { $match: { amount: { $gt: 0 }, key: /^(document|reward:buyer|reward:seller|community-best):/ } },
      { $project: { user: 1, key: 1, parts: { $split: ['$key', ':'] } } },
      {
        $group: {
          _id: {
            user: '$user',
            kind: { $arrayElemAt: ['$parts', 0] },
            source: {
              $cond: [
                { $eq: [{ $arrayElemAt: ['$parts', 0] }, 'reward'] },
                { $arrayElemAt: ['$parts', 2] },
                { $arrayElemAt: ['$parts', 1] },
              ],
            },
          },
          n: { $sum: 1 },
        },
      },
      { $match: { n: { $gt: 1 } } },
      { $limit: 50 },
    ]),
  ]);
  const names = await people(list.map((l) => l.user));
  const counts = metrics[0] || { issued: 0, held: 0, refunded: 0, paid: 0 };
  counts.held = -counts.held - counts.refunded - counts.paid;
  const rows = list.map((entry) => ({
    id: entry.id,
    user: entry.user,
    name: names.get(entry.user!),
    createdAt: entry.createdAt,
    amount: entry.amount,
    key: entry.key,
    reason: entry.reason,
    balanceAfter: entry.balanceAfter,
  }));
  res.json({ total, counts, rows, duplicates });
});
