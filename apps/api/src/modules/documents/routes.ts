import { Router } from 'express';
import mongoose, { Types } from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { auth, checkParticipation, requireStudent } from '../../middlewares/auth.js';
import { HttpError, fail } from '../../middlewares/errors.js';
import { academicRegions, listingCategories, listingTypes } from '../../../../../packages/contracts/index.js';
import { objectId } from '../../validation.js';
import { schoolIdsInRegion } from '../academic/catalog.js';
import type { User } from '../users/profile.js';
import { findAvailableDocuments, listingCategoryExpression, serializeDoc, serializeDocuments } from './service.js';
import { storeMedia, pdfBytes } from '../media/storage.js';
import { listing } from './validation.js';
import { buildPdfCover } from './pdf-cover.js';

const router = Router();

router.get('/documents', async (req, res) => {
  const query = z.object({ q: z.string().max(100).optional(), region: z.string().refine(region => academicRegions.some(item => item.name === region)).optional(), scope: z.enum(['national', 'local', 'network']).optional(), category: z.enum(listingCategories).optional(), type: z.enum([...listingTypes, 'photo-corner']).optional() }).parse(req.query);
  if (query.scope === 'local' && !query.region) return fail(400, 'Hãy chọn khu vực để xem tài liệu nội vùng.');
  const match: Record<string, unknown> = { status: 'approved' };
  if (query.q) {
    const regex = new RegExp(query.q.replace(/[.*+?^{}()|[\]\\$]/g, '\\$&'), 'iu');
    const categories = listingCategories.filter(category => regex.test(category));
    match.$or = [{ title: regex }, { subject: regex }, { category: regex },
      ...(categories.length ? [{ $expr: { $in: [listingCategoryExpression, categories] } }] : [])];
  }
  if (query.category) match.$expr = { $eq: [listingCategoryExpression, query.category] };
  if (query.type) match.type = query.type === 'photo-corner' ? 'gift' : query.type;
  if (query.scope === 'national') {
    if (query.type && query.type !== 'digital') { res.json([]); return; }
    match.type = 'digital';
  } else if (query.region && query.scope !== 'network') {
    const ids = await models.users.find({ $or: [{ region: query.region }, { region: { $exists: false }, schoolId: { $in: schoolIdsInRegion(query.region) } }] }).distinct('_id');
    match.$and = [query.scope === 'local' ? { owner: { $in: ids.map(String) } }
      : { $or: [{ type: 'digital' }, { owner: { $in: ids.map(String) } }] }];
  }
  const documents = await findAvailableDocuments(match, 60);
  res.json(await Promise.all(documents.map(doc => serializeDoc(models.docs.hydrate(doc)))));
});
router.get('/documents/mine', async (req, res) => {
  const user = await auth(req);
  res.json(await serializeDocuments(await models.docs.find({ owner: user.id }).sort({ createdAt: -1 })));
});
router.get('/documents/saved', async (req, res) => {
  const user = await auth(req);
  res.json(await serializeDocuments(await models.docs.find({ _id: { $in: user.saved }, status: 'approved' })));
});
router.get('/documents/library', async (req, res) => {
  const user = await requireStudent(req);
  const [completed, opened] = await Promise.all([
    models.deals.distinct('doc', { buyer: user.id, status: 'completed' }),
    models.opens.aggregate<{ _id: string; latest: Date }>([
      { $match: { user: user.id, doc: { $type: 'string' } } },
      { $group: { _id: '$doc', latest: { $max: '$createdAt' } } },
      { $sort: { latest: -1, _id: 1 } },
    ]),
  ]);
  const saved = user.saved || [];
  const recent = opened.map(entry => entry._id);
  const ids = [...new Set([...saved, ...completed, ...recent])].filter(id => typeof id === 'string' && Types.ObjectId.isValid(id));
  const entries = await models.docs.find({ _id: { $in: ids }, status: 'approved' }).sort({ createdAt: -1 });
  res.json({ rows: await serializeDocuments(entries), saved, acquired: completed, recent });
});
router.get('/documents/:id/pdf', async (req, res) => {
  const doc = await models.docs.findOne({ _id: objectId.parse(req.params.id), status: 'approved', type: 'digital' }).select('+pdf +storedPdfUrl');
  if (!doc?.pdf && !doc?.storedPdfUrl) return fail(404, 'Không tìm thấy tệp PDF.');
  if (req.query.download === '1') res.attachment(doc.fileName || 'edushare.pdf');
  else res.set('Content-Disposition', 'inline');
  res.set({ 'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff' });
  const bytes = await pdfBytes(doc);
  res.send(bytes);
});
router.get('/documents/:id/pdf-cover', async (req, res) => {
  const doc = await models.docs.findOne({ _id: objectId.parse(req.params.id), status: 'approved', type: 'digital', hasPdfThumbnail: true })
    .select('_id +pdfThumbnail');
  if (!doc?.pdfThumbnail?.length) return fail(404, 'Chưa có ảnh trang đầu của PDF.');
  res.set({ 'Content-Type': 'image/png', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=60' });
  res.send(Buffer.from(doc.pdfThumbnail));
});
router.post('/documents/:id/open', async (req, res) => {
  const { download } = z.object({ download: z.boolean().optional() }).parse(req.body ?? {});
  const doc = await models.docs.findOne({ _id: objectId.parse(req.params.id), status: 'approved', type: 'digital' }).select('fileUrl fileName');
  if (!doc || (!doc.fileUrl && !doc.fileName)) return fail(404, 'Không tìm thấy tệp tài liệu.');
  let reader: User | undefined;
  if (req.get('authorization')) {
    try { reader = await auth(req); }
    catch (error) { if (!(error instanceof HttpError && [401, 403].includes(error.status))) throw error; }
  }
  await models.opens.create({ doc: doc.id, user: reader?.role === 'student' ? reader.id : undefined });
  const path = '/documents/' + doc.id + '/pdf' + (download ? '?download=1' : '');
  res.json({ url: doc.fileUrl, path: doc.fileUrl ? undefined : path });
});
router.get('/documents/:id', async (req, res) => {
  const doc = await models.docs.findOne({ _id: objectId.parse(req.params.id), status: 'approved' }) || fail(404, 'Không tìm thấy tài liệu.');
  const [detail] = await serializeDocuments([doc]);
  res.json(detail);
});
router.post('/documents', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const { pdf, ...input } = listing.parse(req.body);
  if (input.type === 'digital' && !pdf) return fail(400, 'Hãy tải tệp PDF toàn văn để đăng tài liệu mới.');
  if (input.type !== 'digital' && (!input.cover || !input.condition)) return fail(400, 'Sách in cần ảnh bìa thực tế và mô tả tình trạng.');
  const bytes = pdf ? Buffer.from(pdf, 'base64') : undefined;
  const [storedPdfUrl, coverUrl, preview] = await Promise.all([
    storeMedia(pdf && 'data:application/pdf;base64,' + pdf, 'raw'), storeMedia(input.type === 'digital' ? undefined : input.cover, 'image'),
    bytes ? buildPdfCover(bytes) : undefined,
  ]);
  const doc = await models.docs.create({ ...input, ...preview, fileUrl: undefined, cover: input.type === 'digital' ? undefined : coverUrl || input.cover, storedPdfUrl,
    fileName: pdf ? input.fileName || 'tai-lieu.pdf' : undefined, pdf: !storedPdfUrl ? bytes : undefined,
    owner: user.id, status: 'pending', submittedAt: new Date() });
  res.status(201).json(await serializeDoc(doc));
});
router.patch('/documents/:id', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const id = objectId.parse(req.params.id);
  const editable = { _id: id, owner: user.id, $or: [
    { status: 'revision' },
    { status: { $in: ['approved', 'pending'] }, type: { $in: ['gift', 'barter'] } },
  ] };
  const previous = await models.docs.findOne(editable).select('+pdf +storedPdfUrl')
    || fail(404, 'Chỉ sửa được bài cần bổ sung hoặc bài đang dùng hình thức cũ.');
  const usesOldMode = previous.type === 'gift' || previous.type === 'barter';
  if (usesOldMode && req.body?.type === 'digital') {
    return fail(400, 'Hãy chọn Đổi điểm hoặc Bán giá rẻ cho bài tài liệu giấy.');
  }
  const body = { ...req.body };
  const keepPdf = body.type === 'digital' && !body.fileUrl && !body.pdf;
  const keepCover = body.type === 'digital' ? previous.type === 'digital' : body.cover === previous.cover;
  if (body.type === 'digital' || keepCover) delete body.cover;
  const stored = keepPdf && previous.storedPdfUrl;
  if (stored) body.fileUrl = stored;
  if (keepPdf && !stored && previous.pdf) {
    body.pdf = Buffer.from(previous.pdf).toString('base64');
    body.fileName = previous.fileName;
  }
  const { pdf, ...input } = listing.parse(body);
  const bytes = !keepPdf && pdf ? Buffer.from(pdf, 'base64') : undefined;
  const [uploadedPdf, uploadedCover, preview] = await Promise.all([
    storeMedia(!keepPdf && pdf ? 'data:application/pdf;base64,' + pdf : undefined, 'raw'), storeMedia(input.cover, 'image'),
    bytes ? buildPdfCover(bytes) : undefined,
  ]);
  const nextPdf = uploadedPdf || stored || undefined;
  const nextCover = uploadedCover || input.cover || (keepCover ? previous.cover : undefined);
  if (input.type !== 'digital' && (!nextCover || !input.condition)) return fail(400, 'Sách in cần ảnh bìa thực tế và mô tả tình trạng.');
  const nextFileName = keepPdf ? previous.fileName : input.fileName || 'tai-lieu.pdf';
  const fileUrl = stored ? undefined : input.fileUrl;
  const doc = await mongoose.connection.transaction(async session => {
    if (usesOldMode) {
      if (await models.deals.exists({ doc: id, status: { $in: ['requested', 'scheduled', 'waiting', 'completed'] } }).session(session) ||
        await models.swapOffers.exists({ 'books.doc': id, status: { $in: ['proposed', 'agreed'] } }).session(session)) {
        return fail(409, 'Bài này đang có giao dịch hoặc đã giao nhận. Bạn có thể theo dõi trong Lịch sử giao dịch.');
      }
    }
    return await models.docs.findOneAndUpdate({ ...editable, updatedAt: previous.updatedAt }, { $set: {
        ...preview, title: input.title, subject: input.subject, category: input.category, description: input.description, type: input.type, price: input.price,
        ...(input.condition && { condition: input.condition }), ...(nextCover && { cover: nextCover }), ...(fileUrl && { fileUrl }),
        ...(nextPdf && { storedPdfUrl: nextPdf }), ...(pdf && !nextPdf && { pdf: Buffer.from(pdf, 'base64') }),
        ...((pdf || nextPdf) && { fileName: nextFileName || 'tai-lieu.pdf' }),
        status: 'pending', submittedAt: new Date(), feedback: '',
      }, $unset: { ...(!input.condition && { condition: 1 }), ...(!nextCover && { cover: 1 }),
        ...(!keepCover && { coverSource: 1, coverIllustration: 1 }), ...(!fileUrl && { fileUrl: 1 }),
        ...(!keepPdf && !preview?.pdfThumbnail && { pdfThumbnail: 1 }),
        ...(!keepPdf && preview?.hasPdfThumbnail === undefined && { hasPdfThumbnail: 1 }),
        ...(!keepPdf && !preview?.pdfPageCount && { pdfPageCount: 1 }),
        ...(!nextPdf && { storedPdfUrl: 1 }), ...((!pdf || nextPdf) && { pdf: 1 }), ...(!pdf && !nextPdf && { fileName: 1 }) },
        $inc: { revisions: 1 },
    }, { new: true, session }) || fail(409, 'Bài đăng đã đổi trạng thái.');
  });
  res.json(await serializeDoc(doc));
});
router.post('/documents/:id/save', async (req, res) => {
  const user = await requireStudent(req);
  const id = objectId.parse(req.params.id);
  const doc = await models.docs.exists({ _id: id, status: 'approved' });
  if (!doc) return fail(404, 'Không tìm thấy tài liệu.');
  const { saved } = z.object({ saved: z.boolean() }).parse(req.body);
  await models.users.updateOne({ _id: user.id }, saved ? { $addToSet: { saved: id } } : { $pull: { saved: id } });
  res.json({ saved });
});

export default router;
