import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { requireAdmin, requireStudent } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId } from '../../validation.js';
import { pdfBytes } from '../media/storage.js';
import { approvedPdf } from '../study/content.js';
import { cancelPendingPrints, lockPrintablePdf } from './orders.js';

const router = Router();
// Older clients must not offer stations or spend points on new orders.
router.get('/print/stations', async (req, res) => {
  await requireStudent(req);
  res.json([]);
});
router.get('/print/orders', async (req, res) => {
  const user = await requireStudent(req);
  res.json(await models.printOrders.find({ user: user.id }).sort({ _id: -1 }).limit(25));
});
router.post('/print/orders', async (req, res) => {
  await requireStudent(req);
  res.status(410).json({ error: 'EduShare đã ngừng nhận đơn in PDF.' });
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
