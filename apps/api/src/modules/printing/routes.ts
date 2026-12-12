import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { checkParticipation, requireAdmin, requireStudent } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { academicRegions } from '../../../../../packages/contracts/index.js';
import { objectId, text } from '../../validation.js';
import { userRegion } from '../users/profile.js';
import { delta } from '../points/service.js';
import { pdfBytes } from '../media/storage.js';
import { approvedPdf, indexPdf } from '../study/content.js';
import { cancelPendingPrints, lockPrintablePdf } from './orders.js';

const router = Router();
router.get('/print/stations', async (req, res) => {
  const user = await requireStudent(req);
  res.json(await models.printStations.find({ region: userRegion(user) || null, active: true }).sort('name'));
});
router.get('/print/orders', async (req, res) => {
  const user = await requireStudent(req);
  res.json(await models.printOrders.find({ user: user.id }).sort({ _id: -1 }).limit(25));
});
router.post('/print/orders', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const input = z.object({ doc: objectId, station: objectId, duplex: z.boolean(), binding: z.boolean(),
    points: z.number().int().min(0).max(10000), requestId: z.string().uuid() }).parse(req.body);
  const prior = () => models.printOrders.findOne({ user: user.id, requestId: input.requestId });
  const existing = await prior();
  if (existing) { res.status(200).json(existing); return; }
  const region = userRegion(user) || fail(400, 'Hãy cập nhật khu vực trước khi đặt in.');
  await approvedPdf(input.doc);
  const indexed = await indexPdf(input.doc);
  const pages = indexed.pageCount || fail(422, 'Không đọc được số trang.');
  try {
    const entry = await mongoose.connection.transaction(async session => {
      if (!await lockPrintablePdf(input.doc, session)) return fail(409, 'Tài liệu không còn khả dụng để in.');
      const station = await models.printStations.findOne({ _id: input.station, region, active: true }).session(session)
        || fail(404, 'Trạm in không còn khả dụng trong khu vực.');
      const price = (input.duplex ? station.duplexPrice : station.pagePrice) ?? 0;
      const gross = pages * price + (input.binding ? station.bindingPrice ?? 0 : 0);
      if (input.points * 1000 > gross) return fail(400, 'Số điểm giảm không được lớn hơn tiền in.');
      const [order] = await models.printOrders.create([{ ...input, pages, user: user.id, total: gross - input.points * 1000,
        pickupCode: randomBytes(16).toString('hex'), status: 'requested' }], { session });
      if (input.points) await delta(user.id, 'print:' + order.id, -input.points, 'Giảm giá in tài liệu', session);
      return order;
    });
    res.status(201).json(entry);
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    const order = await prior();
    if (!order) throw error;
    res.status(200).json(order);
  }
});
router.get('/admin/print/orders', async (req, res) => {
  await requireAdmin(req);
  const rows = await models.printOrders.find().sort({ _id: -1 }).limit(50).select('-pickupCode -requestId -user');
  const [docs, stations] = await Promise.all([
    models.docs.find({ _id: { $in: rows.map(row => row.doc) } }).select('title'),
    models.printStations.find({ _id: { $in: rows.map(row => row.station) } }).select('name region'),
  ]);
  const titles = new Map(docs.map(doc => [doc.id, doc.title]));
  const places = new Map(stations.map(station => [station.id, station.name + ' · ' + station.region]));
  res.json(rows.map(row => ({ ...row.toObject(), title: titles.get(row.doc ?? ''), place: places.get(row.station ?? '') })));
});
router.get('/admin/print/stations', async (req, res) => {
  await requireAdmin(req);
  res.json(await models.printStations.find().sort('region name'));
});
router.post('/admin/print/stations', async (req, res) => {
  await requireAdmin(req);
  const price = z.number().int().min(0).max(1000000);
  const input = z.object({ name: text(120), address: text(240),
    region: z.string().refine(region => academicRegions.some(item => item.name === region), 'Khu vực không hợp lệ.'),
    pagePrice: price, duplexPrice: price, bindingPrice: price }).parse(req.body);
  res.status(201).json(await models.printStations.create({ ...input, active: true, demo: false }));
});
router.patch('/admin/print/stations/:id', async (req, res) => {
  await requireAdmin(req);
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  const station = await models.printStations.findByIdAndUpdate(objectId.parse(req.params.id), { $set: { active } }, { new: true })
    || fail(404, 'Không tìm thấy trạm in.');
  res.json(station);
});
router.post('/admin/print/orders/:id/ready', async (req, res) => {
  await requireAdmin(req);
  const id = objectId.parse(req.params.id);
  const order = await mongoose.connection.transaction(async session => {
    const pending = await models.printOrders.findOne({ _id: id, status: 'requested' }).session(session)
      || fail(409, 'Đơn in không còn chờ xử lý.');
    if (!await lockPrintablePdf(pending.doc!, session)) {
      // Repair outstanding orders for documents removed before automatic refunds.
      await cancelPendingPrints(pending.doc!, session);
      return null;
    }
    pending.status = 'ready';
    return pending.save({ session });
  });
  if (!order) return fail(409, 'PDF không còn khả dụng. Đã hủy các đơn chờ in và hoàn điểm đã dùng.');
  res.json({ id: order.id, status: order.status });
});
router.get('/admin/print/orders/:id/pdf', async (req, res) => {
  await requireAdmin(req);
  const order = await models.printOrders.findById(objectId.parse(req.params.id)) || fail(404, 'Không tìm thấy đơn in.');
  if (order.status === 'cancelled') return fail(404, 'Đơn in đã hủy.');
  const doc = await approvedPdf(order.doc!);
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="edushare.pdf"',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.send(await pdfBytes(doc));
});
router.post('/print/redeem', async (req, res) => {
  await requireAdmin(req);
  const { code } = z.object({ code: z.string().trim().regex(/^[a-f0-9]{32}$/) }).parse(req.body);
  const order = await models.printOrders.findOneAndUpdate({ pickupCode: code, status: 'ready' }, { $set: { status: 'collected' } }, { new: true })
    || fail(404, 'Mã lấy bản in không hợp lệ, chưa sẵn sàng hoặc đã dùng.');
  res.json({ id: order.id, status: order.status });
});

export default router;
