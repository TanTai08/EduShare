// Cung cấp API đăng, sửa, xem, lưu và tra cứu tài liệu.
import { enqueue } from '../moderation/queue.js';
import { coverFingerprint, ensureAvailable } from '../moderation/physical.js';
import { Router } from 'express';
import mongoose, { Types } from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { auth, checkParticipation, requireStudent } from '../../middlewares/auth.js';
import { HttpError, fail } from '../../middlewares/errors.js';
import { academicRegions, documentFileFormat, listingCategories, listingTypes } from '../../../../../packages/contracts/index.js';
import { objectId } from '../../validation.js';
import { schoolIdsInRegion } from '../academic/catalog.js';
import type { User } from '../users/profile.js';
import { findAvailableDocuments, listingCategoryExpression, serializeDoc, serializeBatch, serializeDocuments } from './service.js';
import { storeMedia } from '../media/storage.js';
import { listing, listingInput } from './validation.js';
import { sendDocumentFile } from './download.js';
import { buildPdfCover } from './pdf-cover.js';
import { convertWord } from './convert-word.js';
import { isWordFormat, readingFileName } from './reading-pdf.js';
import { discoveryConditions, discoveryOwnerRatings, discoveryQuery, discoveryRanking, searchDiscovery } from './discovery.js';

const router = Router();

async function digitalUpload(pdf?: string, file?: string, fileName?: string) {
  const data = pdf || file;
  if (!data) return;
  const format = pdf ? 'pdf' : documentFileFormat(fileName);
  if (!format) return fail(400, 'Chọn tệp PDF, DOC hoặc DOCX.');
  const displayedName = fileName?.split(/[\\/]/).pop()?.replace(/[\x00-\x1f\x7f]/g, '');
  const name = displayedName && documentFileFormat(displayedName) === format ? displayedName : 'tai-lieu.' + format;
  const bytes = Buffer.from(data, 'base64');
  if (!isWordFormat(format)) return { bytes, name, sourceFileFormat: undefined };
  return { bytes: await convertWord(bytes, format), name: readingFileName({ fileName: name, fileFormat: format }), sourceFileFormat: format };
}

router.get('/documents', async (req, res) => {
  const query = z.object({ q: z.string().max(100).optional(), region: z.string().refine(region => academicRegions.some(item => item.name === region)).optional(), scope: z.enum(['national', 'local', 'network']).optional(), category: z.enum(listingCategories).optional(), type: z.enum([...listingTypes, 'photo-corner']).optional(), ...discoveryQuery, offset: z.coerce.number().int().min(0).max(1000000).default(0), limit: z.coerce.number().int().min(1).max(60).default(60) }).parse(req.query);
  if (query.scope === 'local' && !query.region) return fail(400, 'Hãy chọn khu vực để xem tài liệu nội vùng.');
  const match: Record<string, unknown> = { status: 'approved' };
  if (query.q && !query.sort) {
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
  const filters = await discoveryConditions(query);
  if (query.q && query.sort) filters.push(...await searchDiscovery(query.q));
  if (filters.length) {
    const scopeFilters = Array.isArray(match.$and) ? match.$and : [];
    match.$and = [...scopeFilters, ...filters];
  }
  const documents = await findAvailableDocuments(match, query.limit, undefined, await discoveryRanking(query), query.offset);
  const [rows, ratings] = await Promise.all([
    serializeBatch(documents.map(doc => models.docs.hydrate(doc)), req.query.preview === '1'),
    query.sort && query.sort !== 'reputation'
      ? discoveryOwnerRatings(documents.flatMap(doc => doc.owner ? [doc.owner] : []))
      : undefined,
  ]);
  res.json(rows.map((row, index) => {
    const doc = documents[index];
    const rating = doc.ownerRating ?? (doc.owner ? ratings?.get(doc.owner) : undefined);
    return typeof rating === 'number' ? { ...row, ownerRating: rating } : row;
  }));
});
// Resolve the device's recent IDs in one request, keeping the most recently viewed first.
router.get('/documents/viewed', async (req, res) => {
  const ids = [...new Set(z.string().transform(value => value.split(','))
    .pipe(z.array(objectId).min(1).max(12)).parse(req.query.ids))];
  const docs = await models.docs.find({ _id: { $in: ids }, status: 'approved' });
  const [rows, ratings] = await Promise.all([
    serializeDocuments(docs), discoveryOwnerRatings(docs.flatMap(doc => doc.owner ? [doc.owner] : [])),
  ]);
  const byId = new Map(rows.map(row => [row.id, row]));
  res.set('Cache-Control', 'private, no-store').json(ids.flatMap(id => {
    const row = byId.get(id);
    return row ? [{ ...row, ownerRating: row.owner ? ratings.get(row.owner.id) : undefined }] : [];
  }));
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
router.get(['/documents/:id/pdf', '/documents/:id/file'], async (req, res) => {
  const doc = await models.docs.findOne({ _id: objectId.parse(req.params.id), status: 'approved', type: 'digital' }).select('+pdf +storedPdfUrl');
  if (!doc || (!doc.pdf && !doc.storedPdfUrl)) {
    return fail(404, 'Không tìm thấy tệp tài liệu.');
  }
  const download = req.query.download === '1';
  if (download) res.once('finish', () => {
    if (res.statusCode === 200) {
      void models.docs.updateOne({ _id: doc.id }, { $inc: { downloadCount: 1 } }, { timestamps: false })
        .catch(() => console.warn('Could not count document download', doc.id));
    }
  });
  await sendDocumentFile(res, doc, download);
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
  await models.opens.create({ download, doc: doc.id, user: reader?.role === 'student' ? reader.id : undefined });
  if (download && doc.fileUrl) {
    await models.docs.updateOne({ _id: doc.id }, { $inc: { downloadCount: 1 } }, { timestamps: false });
  }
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
  const { pdf, file, ...input } = listing.parse(req.body);
  if (input.type === 'digital' && !pdf && !file) return fail(400, 'Hãy tải tệp PDF, DOC hoặc DOCX để đăng tài liệu mới.');
  if (input.type !== 'digital' && (!input.cover || !input.condition)) return fail(400, 'Sách in cần ảnh bìa thực tế và mô tả tình trạng.');
  const coverHash = input.type === 'digital' ? undefined : coverFingerprint(input.cover);
  await ensureAvailable(user.id, { ...input, coverHash });
  const upload = await digitalUpload(pdf, file, input.fileName);
  const [storedPdfUrl, coverUrl, preview] = await Promise.all([
    storeMedia(upload?.bytes, 'raw', 'pdf'), storeMedia(input.type === 'digital' ? undefined : input.cover, 'image'),
    upload ? buildPdfCover(upload.bytes) : undefined,
  ]);
  const doc = await mongoose.connection.transaction(async session => {
    await ensureAvailable(user.id, { ...input, coverHash }, undefined, session);
    const [created] = await models.docs.create([{ ...input, ...preview, coverHash, fileUrl: undefined, cover: input.type === 'digital' ? undefined : coverUrl || input.cover, storedPdfUrl,
    fileFormat: upload ? 'pdf' : undefined, sourceFileFormat: upload?.sourceFileFormat, fileName: upload?.name, pdf: !storedPdfUrl ? upload?.bytes : undefined,
    owner: user.id, status: 'pending', submittedAt: new Date() }], { session });
    await enqueue(created,session);
    return created;
  });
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
  const previous = await models.docs.findOne(editable).select('+pdf +storedPdfUrl +coverHash')
    || fail(404, 'Chỉ sửa được bài cần bổ sung hoặc bài đang dùng hình thức cũ.');
  const usesOldMode = previous.type === 'gift' || previous.type === 'barter';
  if (usesOldMode && req.body?.type === 'digital') {
    return fail(400, 'Hãy chọn Đổi điểm hoặc Bán VNĐ cho bài tài liệu giấy.');
  }
  const body = { ...req.body };
  const keepFile = body.type === 'digital' && !body.pdf && !body.file && !body.fileUrl
    && !!(previous.fileUrl || previous.pdf || previous.storedPdfUrl);
  const keepCover = body.type === 'digital' ? previous.type === 'digital' : body.cover === previous.cover;
  if (body.type === 'digital' || keepCover) delete body.cover;
  const { pdf, file, ...input } = listingInput(keepFile).parse(body);
  const upload = await digitalUpload(pdf, file, input.fileName);
  const [uploadedFile, uploadedCover, preview] = await Promise.all([
    storeMedia(upload?.bytes, 'raw', 'pdf'), storeMedia(input.cover, 'image'),
    upload ? buildPdfCover(upload.bytes) : undefined,
  ]);
  const nextCover = uploadedCover || input.cover || (keepCover ? previous.cover : undefined);
  if (input.type !== 'digital' && (!nextCover || !input.condition)) return fail(400, 'Sách in cần ảnh bìa thực tế và mô tả tình trạng.');
  const coverHash = keepCover ? previous.coverHash ?? coverFingerprint(previous.cover ?? undefined) : coverFingerprint(input.cover);
  const nextFile = {
    fileUrl: upload ? undefined : input.fileUrl,
    storedPdfUrl: uploadedFile,
    pdf: uploadedFile ? undefined : upload?.bytes,
    fileName: upload?.name,
    fileFormat: upload ? 'pdf' : undefined, sourceFileFormat: upload?.sourceFileFormat,
  };
  const fileUpdates = keepFile ? {} : Object.fromEntries(Object.entries(nextFile).filter(([, value]) => value != null));
  const fileRemovals = keepFile ? {} : Object.fromEntries(Object.entries(nextFile).filter(([, value]) => value == null).map(([key]) => [key, 1]));
  const doc = await mongoose.connection.transaction(async session => {
    await ensureAvailable(user.id, { ...input, coverHash }, id, session);
    if (usesOldMode) {
      if (await models.deals.exists({ doc: id, status: { $in: ['requested', 'scheduled', 'waiting', 'completed'] } }).session(session) ||
        await models.swapOffers.exists({ 'books.doc': id, status: { $in: ['proposed', 'agreed'] } }).session(session)) {
        return fail(409, 'Bài này đang có giao dịch hoặc đã giao nhận. Bạn có thể theo dõi trong Lịch sử giao dịch.');
      }
    }
    const revised = await models.docs.findOneAndUpdate({ ...editable, updatedAt: previous.updatedAt }, { $set: {
        ...preview, title: input.title, subject: input.subject, category: input.category, description: input.description, type: input.type, price: input.price,
        ...(input.condition && { condition: input.condition }), ...(nextCover && { cover: nextCover }), ...(coverHash && { coverHash }), ...fileUpdates,
        status: 'pending', submittedAt: new Date(), feedback: '',
      }, $unset: { ...(!input.condition && { condition: 1 }), ...(!nextCover && { cover: 1 }), ...(!coverHash && { coverHash: 1 }),
        ...(!keepCover && { coverSource: 1, coverIllustration: 1, coverGrid: 1 }), ...fileRemovals,
        ...(!keepFile && !preview?.pdfThumbnail && { pdfThumbnail: 1 }),
        ...(!keepFile && preview?.hasPdfThumbnail === undefined && { hasPdfThumbnail: 1 }),
        ...(!keepFile && !preview?.pdfPageCount && { pdfPageCount: 1 }),
      },
        $inc: { revisions: 1 },
    }, { new: true, session }) || fail(409, 'Bài đăng đã đổi trạng thái.');
    if (!keepFile && previous.type === 'digital') {
      await models.study.deleteOne({ doc: id }).session(session);
      await models.convertedDocuments.deleteOne({ _id: id }, { session });
    }
    await enqueue(revised,session);
    return revised;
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
  const key = { user: user.id, doc: id, kind: 'save' };
  await (saved ? models.interests.updateOne(key, { $set: key }, { upsert: true }).exec()
    : models.interests.deleteOne(key).exec()).catch(() => console.warn('Không ghi được thời điểm lưu tài liệu.'));
  res.json({ saved });
});

export default router;
