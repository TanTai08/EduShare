import { Router } from 'express';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { models } from '../../models.js';
import { requireAdmin } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { listSchools, listMajors } from '../academic/catalog.js';
import { listingCategoryExpression } from '../documents/service.js';
import { academicRegions } from '../../../../../packages/contracts/index.js';

type Period = { from: Date; to: Date };
type Identity = { schoolId?: string | null; customSchool?: string | null; region?: string | null };
const identity = { schoolId: '$schoolId', customSchool: '$customSchool', region: '$region' };

export function directory() {
  const catalog = new Map(listSchools().map((school) => [school.id, school]));
  const rows = new Map<
    string,
    { id: string; name: string; region: string; members: number; posts: number; pending: number }
  >();
  for (const { id, name, region } of catalog.values())
    rows.set(id, { id, name, region, members: 0, posts: 0, pending: 0 });
  function resolve(user: Identity) {
    const known = catalog.get(user.schoolId || '');
    if (known) return rows.get(known.id)!;
    const name = user.customSchool?.trim().replace(/\s+/g, ' ') || 'Trường chưa xác định';
    const region = user.region?.trim() || '';
    const id =
      'other-' +
      createHash('sha256')
        .update(JSON.stringify([region, name.normalize().toLowerCase()]))
        .digest('hex');
    if (!rows.has(id)) rows.set(id, { id, name, region, members: 0, posts: 0, pending: 0 });
    return rows.get(id)!;
  }
  return { rows, resolve };
}

const periodQuery = z.object({ days: z.coerce.number().int().min(0).max(90).default(0) });
export function schoolRoutes(dateRange: (days: number, now: Date) => Period) {
  const router = Router();
  function dates(days: number) {
    const { from, to } = dateRange(days, new Date());
    return { $gte: from, $lt: to };
  }
  router.get('/admin/stats/schools', async (req, res) => {
    await requireAdmin(req);
    const { days } = periodQuery.parse(req.query);
    const range = dates(days);
    const groups = await models.users.aggregate<{ _id: Identity; members: number; posts: number; pending: number }>([
      { $project: { ...identity, createdAt: 1, userId: { $toString: '$_id' } } },
      {
        $lookup: {
          from: models.docs.collection.name,
          localField: 'userId',
          foreignField: 'owner',
          pipeline: [
            {
              $match: {
                $or: [
                  { status: 'approved', ...(days && { approvedAt: range }) },
                  { status: 'pending', ...(days && { submittedAt: range }) },
                ],
              },
            },
            {
              $group: {
                _id: null,
                posts: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
                pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
              },
            },
          ],
          as: 'counts',
        },
      },
      {
        $group: {
          _id: identity,
          members: {
            $sum: days
              ? { $cond: [{ $and: [{ $gte: ['$createdAt', range.$gte] }, { $lt: ['$createdAt', range.$lt] }] }, 1, 0] }
              : 1,
          },
          posts: { $sum: { $arrayElemAt: ['$counts.posts', 0] } },
          pending: { $sum: { $arrayElemAt: ['$counts.pending', 0] } },
        },
      },
    ]);
    const { rows, resolve } = directory();
    for (const group of groups) {
      const row = resolve(group._id);
      row.members += group.members;
      row.posts += group.posts;
      row.pending += group.pending;
    }
    res.json({ rows: [...rows.values()], regions: academicRegions.map((r) => r.name) });
  });

  router.get('/admin/stats/schools/:id/:kind', async (req, res) => {
    await requireAdmin(req);
    const { id, kind } = z.object({ id: z.string().max(120), kind: z.enum(['members', 'posts']) }).parse(req.params);
    const {
      days,
      q,
      page,
      limit,
      export: exporting,
    } = periodQuery
      .extend({
        export: z.literal('1').optional(),
        q: z.string().trim().max(130).default(''),
        page: z.coerce.number().int().min(1).max(1000000).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(6),
      })
      .parse(req.query);
    const { rows, resolve } = directory();
    const skip = (page - 1) * limit;
    const search = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu');
    let schoolFilter: Record<string, unknown> = { schoolId: id };
    if (!rows.has(id)) {
      const groups = await models.users.aggregate<{ _id: Identity }>([{ $group: { _id: identity } }]);
      const matching = groups.filter((g) => resolve(g._id).id === id);
      if (!matching.length) return fail(404, 'Không tìm thấy trường.');
      schoolFilter = {
        $or: matching.map(({ _id: u }) => ({
          schoolId: u.schoolId ?? null,
          customSchool: u.customSchool ?? null,
          region: u.region ?? null,
        })),
      };
    }
    if (kind === 'members') {
      const match = { ...schoolFilter, ...(days && { createdAt: dates(days) }), ...(q && { name: search }) };
      const [total, members] = await Promise.all([
        models.users.countDocuments(match),
        models.users
          .find(match)
          .select('name schoolId majorId customMajor' + (exporting ? '' : ' avatar'))
          .sort({ name: 1, _id: 1 })
          .skip(skip)
          .limit(limit),
      ]);
      res.json({
        total,
        rows: members.map((u) => ({
          id: u.id,
          name: u.name,
          avatar: u.avatar,
          major: listMajors(u.schoolId).find((m) => m.id === u.majorId)?.name || u.customMajor,
        })),
      });
      return;
    }
    const owners = await models.users.find(schoolFilter).select('name').lean();
    const names = new Map(owners.map((u) => [String(u._id), u.name]));
    const match = {
      owner: { $in: [...names.keys()] },
      status: 'approved',
      ...(days && { approvedAt: dates(days) }),
      ...(q && { title: search }),
    };
    const [total, posts] = await Promise.all([
      models.docs.countDocuments(match),
      models.docs.aggregate([
        { $match: match },
        { $sort: { approvedAt: -1, _id: 1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $project: {
            _id: 0,
            id: { $toString: '$_id' },
            title: 1,
            type: 1,
            owner: 1,
            ...(!exporting && { cover: 1 }),
            category: listingCategoryExpression,
          },
        },
      ]),
    ]);
    res.json({ total, rows: posts.map((p) => ({ ...p, owner: names.get(p.owner) })) });
  });
  return router;
}
