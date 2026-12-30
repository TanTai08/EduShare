// Trả danh sách tài liệu gợi ý và ghi nhận tương tác của sinh viên.
import { readFileSync } from 'node:fs';
import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { academicRegions, publishedListingTypes } from '../../../../../packages/contracts/index.js';
import { requireStudent } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { models } from '../../models.js';
import { objectId } from '../../validation.js';
import { schoolIdsInRegion } from '../academic/catalog.js';
import { discoveryOwnerRatings } from '../documents/discovery.js';
import { serializeBatch } from '../documents/service.js';
import { privateUser, type User } from '../users/profile.js';
import { recommend } from './relevance.js';
import { type Signal } from './rank.js';

const router = Router();
function loadModel() {
  if (!process.env.RECOMMENDER_MODEL) return;
  try {
    return z.object({ version: z.literal(1), coefficients: z.array(z.number().finite()).length(5),
      intercept: z.number().finite() }).parse(JSON.parse(readFileSync(process.env.RECOMMENDER_MODEL, 'utf8')));
  } catch { console.warn('Mô hình gợi ý không hợp lệ, dùng trọng số mặc định.'); }
}
const model = loadModel();

async function signals(user: User) {
  const [events, opens, deals] = await Promise.all([
    models.interests.find({ user: user.id }).sort({ updatedAt: -1 }).limit(500).lean(),
    models.opens.find({ user: user.id }).sort({ createdAt: -1 }).limit(150).lean(),
    models.deals.find({ buyer: user.id, status: 'completed' }).select('doc updatedAt').sort({ updatedAt: -1 }).limit(100).lean(),
  ]);
  const history: Signal[] = [];
  for (const e of events) if (e.doc && e.kind !== 'save') history.push({ id: e.doc, kind: e.kind, at: +e.updatedAt });
  for (const e of opens) if (e.doc) history.push({ id: e.doc, kind: e.download ? 'download' : 'view', at: +e.createdAt });
  for (const e of deals) if (e.doc) history.push({ id: e.doc, kind: 'deal', at: +e.updatedAt });
  for (const id of user.saved.slice(-150)) {
    const saved = events.find(e => e.kind === 'save' && e.doc === id);
    history.push({ id, kind: 'save', at: saved ? +saved.updatedAt : Date.now() - 30 * 86400000 });
  }
  return history.filter(e => Number.isFinite(e.at) && Types.ObjectId.isValid(e.id));
}

router.get('/recommendations', async (req, res) => {
  const user = await requireStudent(req);
  const { region, similar } = z.object({ similar: objectId.optional(), region: z.string().refine(r => academicRegions.some(a => a.name === r)).optional() }).parse(req.query);
  const source = similar && await models.docs.findOne({ _id: similar, status: 'approved' }).select('title subject').lean();
  if (similar && !source) return fail(404, 'Tài liệu không khả dụng.');
  const home = privateUser(user).region;
  const area = region || home;
  const local = area ? await models.users.distinct('_id', { $or: [{ region: area },
    { region: { $exists: false }, schoolId: { $in: schoolIdsInRegion(area) } }] }) : [];
  const nearby = { owner: { $in: local.map(String) } };
  const eligible = region
    ? [{ ...nearby, ...(region !== home && { type: 'digital' }) }]
    : [nearby, { type: 'digital' }];
  const fields = 'title subject description owner type downloadCount';
  const [history, pool] = await Promise.all([
    signals(user),
    models.docs.find({ status: 'approved', type: { $in: publishedListingTypes },
      owner: { $ne: user.id }, $or: eligible })
      .select(fields).sort({ createdAt: -1, _id: -1 }).limit(500).lean(),
  ]);
  const ids = new Set(pool.map(d => String(d._id)));
  const [extra, claimed, hidden] = await Promise.all([
    models.docs.find({ status: 'approved', _id: { $in: history.map(e => e.id).filter(id => !ids.has(id)) } }).select(fields).lean(),
    models.deals.distinct('doc', { doc: { $in: [...ids] }, status: { $in: ['requested', 'scheduled', 'waiting', 'completed'] } }),
    models.interests.distinct('doc', { user: user.id, kind: 'hide' }),
  ]);
  for (const id of [...claimed, ...hidden, ...user.saved]) if (id) ids.delete(id);
  // Keep consumed items in the TF-IDF corpus, but recommend something else.
  const yesterday = Date.now() - 86400000;
  for (const event of history) {
    if (event.kind === 'download' || event.kind === 'read' || event.kind === 'deal' ||
        (event.at > yesterday && (event.kind === 'view' || event.kind === 'search'))) ids.delete(event.id);
  }
  const docs = [...pool, ...extra];
  const owners = await models.users.find({ _id: { $in: [...new Set(docs.map(d => d.owner).filter(id => id && Types.ObjectId.isValid(id)))] } })
    .select('schoolId customSchool status');
  const profiles = new Map(owners.filter(u => u.status !== 'locked' && u.status !== 'restricted').map(u => [String(u.id), privateUser(u)]));
  const items = docs.map(d => {
    const owner = profiles.get(d.owner || '');
    if (!owner) ids.delete(String(d._id));
    return { id: String(d._id), title: d.title || '', subject: d.subject || '', description: d.description,
      downloads: d.downloadCount, school: owner?.school };
  });
  const top = recommend(items, ids, history, privateUser(user), model, source ? {
    id: String(source._id), title: source.title || '', subject: source.subject || '',
  } : undefined).slice(0, source ? 5 : 10);
  const records = await models.docs.find({ status: 'approved', _id: { $in: top.map(t => t.id) } });
  const [ratings, listings] = await Promise.all([
    discoveryOwnerRatings(records.flatMap(d => d.owner ? [d.owner] : [])),
    serializeBatch(records, req.query.preview === '1'),
  ]);
  const byId = new Map(listings.map(row => [row.id, row]));
  const rows = top.filter(t => byId.has(t.id));
  const batch = !source && rows.length ? await models.suggestions.create({ user: user.id, rows: rows.map(t => ({ doc: t.id, x: t.x })) }) : null;
  const itemsWithReasons = rows.map(t => {
    const listing = byId.get(t.id)!;
    return { ...listing, ownerRating: ratings.get(listing.owner?.id ?? ''), reason: t.reason };
  });
  res.set('Cache-Control', 'private, no-store').json({ batch: batch?.id, items: itemsWithReasons });
});

router.post('/recommendations/events', async (req, res) => {
  const user = await requireStudent(req);
  const { doc, kind, batch } = z.object({ doc: objectId, kind: z.enum(['view', 'read', 'search', 'hide']), batch: objectId.optional() }).parse(req.body);
  if (!await models.docs.exists({ _id: doc, status: 'approved', owner: { $ne: user.id } })) return fail(404, 'Tài liệu không khả dụng.');
  const key = { user: user.id, doc, kind };
  await models.interests.updateOne(key, { $set: key }, { upsert: true });
  if (batch && kind === 'view') {
    await models.suggestions.updateOne({ _id: batch, user: user.id, 'rows.doc': doc,
      createdAt: { $gte: new Date(Date.now() - 3600000) } }, { $addToSet: { clicked: doc } });
  }
  res.sendStatus(204);
});
export default router;
