import { Router } from 'express';
import { z } from 'zod';
import { models } from '../../models.js';
import { auth, checkParticipation, requireAdmin, requireStudent } from '../../middlewares/auth.js';
import { academicRegions } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';
import { objectId, text } from '../../validation.js';
import { activeStates, changeTime, checkHandoffCode, createDeal, issueHandoff, scanHandoff, updateDeal } from './service.js';
import { dealInput } from './validation.js';
import { publicUser, userRegion } from '../users/profile.js';

import { notify } from '../realtime/socket.js';

const router = Router();

router.get('/handoff/places', async (req, res) => {
  const user = await requireStudent(req);
  res.json(await models.pickupPlaces.find({ region: userRegion(user) || null, active: true }).sort('name'));
});
router.get('/admin/handoff/places', async (req, res) => {
  await requireAdmin(req);
  res.json(await models.pickupPlaces.find().sort('region name'));
});
router.post('/admin/handoff/places', async (req, res) => {
  await requireAdmin(req);
  const input = z.object({ name: text(100), address: text(120), kind: z.enum(['campus', 'locker']),
    region: z.string().refine(region => academicRegions.some(item => item.name === region), 'Khu vực không hợp lệ.') }).parse(req.body);
  res.status(201).json(await models.pickupPlaces.create({ ...input, active: true, demo: false }));
});
router.patch('/admin/handoff/places/:id', async (req, res) => {
  await requireAdmin(req);
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  const place = await models.pickupPlaces.findByIdAndUpdate(objectId.parse(req.params.id), { $set: { active } }, { new: true });
  res.status(place ? 200 : 404).json(place || { error: 'Không tìm thấy điểm hẹn.' });
});
router.post('/deals', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const input = dealInput.parse(req.body);
  const deal = await createDeal(user, input);
  notify(req, [deal.buyer, deal.seller], 'deal:changed', deal.id);
  res.status(201).json(deal);
});
router.get('/deals', async (req, res) => {
  const user = await auth(req);
  const participant = { $or: [{ buyer: user.id }, { seller: user.id }] };
  const before = objectId.optional().parse(req.query.before);
  const closed = { ...participant, status: { $in: ['cancelled', 'completed'] } };
  const cursor = before && await models.deals.findOne({ ...closed, _id: before }).select('updatedAt');
  if (before && !cursor) return fail(400, 'Mốc lịch sử không hợp lệ.');
  // Never page out a live reservation. A cancellation of an old deal is a new history event.
  const active = before ? [] : await models.deals.find({ ...participant, status: { $in: activeStates } }).sort({ createdAt: -1 });
  const history = await models.deals.find({ ...closed, ...(cursor && { $and: [{ $or: [
    { updatedAt: { $lt: cursor.updatedAt } }, { updatedAt: cursor.updatedAt, _id: { $lt: cursor._id } },
  ] }] }) }).sort({ updatedAt: -1, _id: -1 }).limit(75);
  const deals = [...new Map([...active, ...history].map(deal => [deal.id, deal])).values()];
  const counterparties = await models.users.find({ _id: { $in: [...new Set(deals.map(deal => deal.buyer === user.id ? deal.seller : deal.buyer))] } });
  const people = new Map(counterparties.map(person => [person.id, publicUser(person)]));
  const documents = await models.docs.find({ _id: { $in: deals.map(deal => deal.doc) } }).select('title cover').lean();
  const byId = new Map(documents.map(doc => [String(doc._id), doc]));
  const oldPickupIds = deals.flatMap(deal => deal.pickup && !deal.pickupKind ? [deal.pickup] : []);
  const oldPlaces = oldPickupIds.length
    ? await models.pickupPlaces.find({ _id: { $in: oldPickupIds } }).select('kind demo').lean() : [];
  const placeById = new Map(oldPlaces.map(place => [String(place._id), place]));
  const completedIds = deals.filter(deal => deal.status === 'completed').map(deal => deal.id);
  const reviewed = new Set(completedIds.length
    ? await models.reviews.distinct('deal', { deal: { $in: completedIds }, from: user.id })
    : []);
  res.json(deals.map(deal => {
    const oldPlace = deal.pickup ? placeById.get(deal.pickup) : undefined;
    return { ...deal.toObject(), reviewed: reviewed.has(deal.id), pickupKind: deal.pickupKind ?? oldPlace?.kind,
      pickupDemo: deal.pickupDemo ?? oldPlace?.demo, document: byId.get(deal.doc!),
      counterparty: people.get((deal.buyer === user.id ? deal.seller : deal.buyer)!) };
  }));
});
router.post('/deals/:id/action', async (req, res) => {
  const user = await requireStudent(req);
  const { action } = z.object({ action: z.enum(['accept', 'cancel', 'confirm']) }).parse(req.body);
  const entry = await updateDeal(user.id, objectId.parse(req.params.id), action);
  notify(req, [entry.buyer, entry.seller], 'deal:changed', entry.id);
  res.json(entry);
});

router.post('/deals/:id/time', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const input = z.object({ action: z.enum(['propose', 'agree', 'decline']), time: text(80) }).parse(req.body);
  const entry = await changeTime(user.id, objectId.parse(req.params.id), input.action, input.time);
  notify(req, [entry.buyer, entry.seller], 'deal:changed', entry.id);
  res.json(entry);
});

router.post('/deals/:id/qr', async (req, res) => {
  const user = await requireStudent(req);
  res.json(await issueHandoff(user.id, objectId.parse(req.params.id)));
});
router.post('/deals/:id/scan', async (req, res) => {
  const user = await requireStudent(req);
  const { code } = z.object({ code: checkHandoffCode }).parse(req.body);
  const entry = await scanHandoff(user.id, objectId.parse(req.params.id), code);
  const { qrHash: _hash, qrExpires: _expires, ...data } = entry.toObject();
  notify(req, [entry.buyer, entry.seller], 'deal:changed', entry.id);
  res.json(data);
});

export default router;
