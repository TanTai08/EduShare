// Cung cấp API duyệt bài, quản lý tài khoản, xử lý báo cáo và thống kê.
import { visibleFeedback } from '../moderation/feedback.js';
import { dateWindow } from './dateWindow.js';
import { adminScope, filterOptions, activity } from './scope.js';
import { schoolRoutes } from './schools.js';
import { riskTier } from '../moderation/scoring.js';
import { operations } from './operations.js';
import { moderationRouter } from '../moderation/routes.js';
import { Router, type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { isPublishedListingType, listingCategories, listingTypes } from '../../../../../packages/contracts/index.js';
import { models } from '../../models.js';
import { requireAdmin } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId } from '../../validation.js';
import { findSchool } from '../academic/catalog.js';
import { hashToken } from '../auth/session.js';
import { awardPdfApproval, preparePdfReview, reviewPdf } from '../documents/approval-reward.js';
import { isWordFormat, readingPdfBytes } from '../documents/reading-pdf.js';
import { listingCategoryExpression, serializeBatch, serializeDoc } from '../documents/service.js';
import { sendDocumentFile } from '../documents/download.js';
import { cancelRemovedListing } from '../deals/service.js';
import { notify, disconnectRealtime } from '../realtime/socket.js';
import { prepareStudy } from '../study/content.js';
import { publicUser, privateUser } from '../users/profile.js';

type User = InstanceType<typeof models.users>;
type Doc = InstanceType<typeof models.docs>;
const day = 86_400_000;
const highPriority = /bản quyền|lừa đảo|copyright|fraud/i;
const accountStates = ['active', 'restricted', 'locked'] as const;
const postStates = ['pending', 'approved', 'revision', 'rejected', 'removed'] as const;
const note = z.string().trim().max(500).default('');
const paging = {
  q: z.string().trim().max(130).default(''),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  order: z.enum(['new', 'old']).default('new'),
};
const matchText = (q: string) => new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu');
function idFilter(q: string, prefix: string) {
  if (/^[a-f\d]{24}$/i.test(q)) return [{ _id: q }];
  const code = q.replace(new RegExp('^#?' + prefix, 'i'), '');
  if (!/^[a-f\d]{6}$/i.test(code)) return [];
  return [{ $expr: { $eq: [{ $substrBytes: [{ $toString: '$_id' }, 18, 6] }, code.toLowerCase()] } }];
}
const sortBy = (order: 'new' | 'old'): 1 | -1 => order === 'new' ? -1 : 1;
const offset = (p: { page: number; limit: number }) => (p.page - 1) * p.limit;
const accountState = (status?: string | null) => status || 'active';
const accountMatch = (status?: string) => status === 'active'
  ? { $or: [{ status: 'active' }, { status: null }] } : status ? { status } : {};


async function audit(actor: string, target: string, kind: string, action: string, message: string, session: mongoose.ClientSession) {
  await models.moderationLog.create([{ actor, target, kind, action, note: message }], { session });
}

export async function inspectPendingPdf(id: string, verifiedContentPages?: number) {
    const doc = await models.docs.findOne({ _id: id, status: 'pending' }).select('+pdf +storedPdfUrl')
      || fail(409, 'Bài đăng đã được xử lý.');
    if (!isPublishedListingType(doc.type)) return fail(409, 'Bài dùng hình thức cũ. Hãy yêu cầu người đăng chọn Đổi điểm hoặc Bán VNĐ.');
    if (doc.type === 'digital' && isWordFormat(doc.fileFormat) && !doc.fileUrl) await readingPdfBytes(doc);
    const review = doc.type === 'digital' ? await reviewPdf(doc, verifiedContentPages) : undefined;
    if (review) await preparePdfReview();
    return { review, prepare: !!review || !!doc.sourceFileFormat || isWordFormat(doc.fileFormat), updatedAt: doc.updatedAt };
  }

export async function decidePost(actor: string, id: string, decision: string, feedback: string, session: mongoose.ClientSession,
    inspection?: Awaited<ReturnType<typeof inspectPendingPdf>>) {
    const doc = await models.docs.findOneAndUpdate({ _id: id, status: 'pending', ...(inspection && { updatedAt: inspection.updatedAt }) }, {
      status: decision, feedback, ...(decision === 'approved' && { approvedAt: new Date() }),
    }, { session, new: true }) || fail(409, 'Bài đăng đã được xử lý.');
    if (decision === 'approved') {
      // Serialize approval with account restrictions, including bulk decisions.
      const owner = await models.users.updateOne({ _id: doc.owner, status: { $nin: ['locked', 'restricted'] } },
        { $inc: { dealVersion: 1 } }, { session });
      if (!owner.matchedCount) return fail(409, 'Tài khoản người đăng không còn hoạt động bình thường.');
    }
    const points = await awardPdfApproval(doc, inspection?.review, session);
    const rewardNote = decision === 'approved' && inspection?.review ? 'Thưởng PDF ' + points + ' EduPoints.' : '';
    await audit(actor, doc.id, 'post', decision, [feedback, rewardNote].filter(Boolean).join(' '), session);
    return points;
  }
export function createAdminRouter() {
  const router = Router();
  router.use(moderationRouter);
  router.use(operations);
  router.use(schoolRoutes());
  router.get('/admin/filter-options',async(req,res)=>{
    await requireAdmin(req);
    res.json(await filterOptions());
  });
  async function decide(req: Request, res: Response, legacy = false) {
    const admin = await requireAdmin(req);
    const id = objectId.parse(req.params.id);
    const verifiedContentPages = z.number().int().min(0).max(150).optional();
    const input = legacy ? z.object({ approved: z.boolean(), feedback: note, verifiedContentPages }).transform(v => ({
      decision: v.approved ? 'approved' : 'revision', feedback: v.feedback, verifiedContentPages: v.verifiedContentPages,
    })).parse(req.body) : z.object({ decision: z.enum(['approved', 'revision', 'rejected']), feedback: note, verifiedContentPages }).parse(req.body);
    if (!legacy && input.decision !== 'approved' && !input.feedback) return fail(400, 'Hãy nhập lý do.');
    const feedback = input.feedback || (input.decision === 'revision' ? 'Vui lòng kiểm tra thông tin tài liệu.' : '');
    const inspection = input.decision === 'approved' ? await inspectPendingPdf(id, input.verifiedContentPages) : undefined;
    const points = await mongoose.connection.transaction(session => decidePost(admin.id, id, input.decision, feedback, session, inspection));
    if (inspection?.prepare) void prepareStudy(id).catch(() => undefined);
    res.json({ ok: true, points });
  }

  router.get('/moderation', async (req, res) => {
    await requireAdmin(req);
    res.json(await serializeBatch(await models.docs.find({ status: 'pending' }).limit(50)));
  });
  router.post('/moderation/:id', (req, res) => decide(req, res, true));
  router.post('/admin/posts/bulk-approve', async (req, res) => {
    const admin = await requireAdmin(req);
    const ids = [...new Set(z.object({ ids: z.array(objectId).min(1).max(25) }).parse(req.body).ids)];
    const inspections: Awaited<ReturnType<typeof inspectPendingPdf>>[] = [];
    for (const id of ids) inspections.push(await inspectPendingPdf(id));
    await mongoose.connection.transaction(async session => {
      for (const [index, id] of ids.entries()) await decidePost(admin.id, id, 'approved', '', session, inspections[index]);
    });
    for (const [index, id] of ids.entries()) {
      if (inspections[index]?.prepare) void prepareStudy(id).catch(() => undefined);
    }
    res.json({ ok: true });
  });
  router.post('/admin/posts/:id/decision', (req, res) => decide(req, res));

  router.get('/admin/posts', async (req, res) => {
    await requireAdmin(req);
    const query = z.object({ ...paging, status: z.enum(postStates).optional(), category: z.string().max(70).optional(),
      type: z.enum(listingTypes).optional() }).parse(req.query);
    const { status, category, type, q, order, limit } = query;
    const scope = await adminScope(req.query);
    const filter: mongoose.FilterQuery<Doc> = { ...(status && { status }), ...(type && { type }) };
    if (category && listingCategories.some(label => label === category)) {
      filter.$expr = { $eq: [listingCategoryExpression, category] };
    } else if (category) filter.category = category;
    if (q) {
      const regex = matchText(q);
      const owners = await models.users.find({ name: regex }).distinct('_id');
      filter.$or = [{ title: regex }, { subject: regex }, { owner: { $in: owners.map(String) } }];
    }
    if (Object.keys(scope.posts).length) filter.$and = [scope.posts];
    const [rows, total] = await Promise.all([
      models.docs.find(filter).sort({ submittedAt: sortBy(order), createdAt: sortBy(order), _id: sortBy(order) }).skip(offset(query)).limit(limit),
      models.docs.countDocuments(filter),
    ]);
    if (req.query.cards === '1' && rows.length) {
      const ids = rows.map(row => row.id);
      const [listings, covers, jobs] = await Promise.all([
        serializeBatch(rows),
        models.docs.find({ _id: { $in: ids } }).select('_id +pdfThumbnail'),
        models.moderationJobs.find({ _id: { $in: ids } }).select('priority result.score'),
      ]);
      const coverById = new Map(covers.map(doc => [doc.id, doc.pdfThumbnail]));
      const jobById = new Map(jobs.map(job => [job.id, job]));
      const cards = listings.map(row => {
        const cover = coverById.get(row.id);
        const job = jobById.get(row.id);
        const score = job?.result?.score;
        return {
          ...row,
          ...(cover?.length && { cover: 'data:image/png;base64,' + cover.toString('base64') }),
          ...(typeof score === 'number' && { risk: { score, tier: riskTier(score, job?.priority !== 0) } }),
        };
      });
      return res.json({ rows: cards, total });
    }
    res.json({ rows: await serializeBatch(rows), total });
  });
  router.get('/admin/posts/:id', async (req, res) => {
    await requireAdmin(req);
    const doc = await models.docs.findById(objectId.parse(req.params.id)).select('+pdfThumbnail') || fail(404, 'Không tìm thấy bài đăng.');
    if (doc.pdfThumbnail?.length) doc.cover = 'data:image/png;base64,' + doc.pdfThumbnail.toString('base64');
    const history = await models.moderationLog.find({ target: doc.id, $or: [{ kind: 'post' }, { kind: 'report', action: 'remove' }] })
      .sort({ createdAt: -1 }).limit(20).select('action note createdAt').lean();
    for (const entry of history) entry.note = visibleFeedback(entry.note);
    const job = await models.moderationJobs.findById(doc.id).select('-token');
    if (doc.status === 'pending' && job && typeof job.result?.score === 'number') {
      job.priority = riskTier(job.result.score, job.priority !== 0);
    }
    const matched = job?.result?.match ? await models.docs.findById(job.result.match) : null;
    res.json({ ...await serializeDoc(doc), history, job, match: matched ? await serializeDoc(matched) : undefined });
  });
  router.post('/admin/posts/:id/preview', async (req, res) => {
    const admin = await requireAdmin(req);
    const doc = await models.docs.findById(objectId.parse(req.params.id)).select('fileUrl fileName') || fail(404, 'Không tìm thấy bài đăng.');
    if (doc.fileUrl) {
      if (!doc.fileUrl.startsWith('https://')) return fail(400, 'Liên kết tài liệu không hợp lệ.');
      res.json({ url: doc.fileUrl }); return;
    }
    if (!doc.fileName || !await models.docs.exists({ _id: doc.id, $or: [{ pdf: { $exists: true } }, { storedPdfUrl: { $exists: true } }] })) return fail(404, 'Bài đăng không đính kèm tệp.');
    const token = randomBytes(32).toString('hex');
    await models.previews.create({ hash: hashToken(token), doc: doc.id, user: admin.id,
      session: hashToken(req.get('authorization')!.slice(7)), expires: new Date(Date.now() + 60_000) });
    res.json({ path: '/admin/previews/' + token });
  });
  router.get('/admin/previews/:token', async (req, res) => {
    const key = z.string().regex(/^[a-f0-9]{64}$/).parse(req.params.token);
    const preview = await models.previews.findOne({ hash: hashToken(key), expires: { $gt: new Date() } }) || fail(404, 'Liên kết xem thử đã hết hạn.');
    const [valid, admin, doc] = await Promise.all([
      models.tokens.exists({ hash: preview.session, user: preview.user, expires: { $gt: new Date() } }),
      models.users.exists({ _id: preview.user, role: 'admin', status: { $ne: 'locked' } }),
      models.docs.findById(preview.doc).select('+pdf +storedPdfUrl'),
    ]);
    if (!valid || !admin || !doc || (!doc.pdf && !doc.storedPdfUrl)) return fail(404, 'Không tìm thấy tệp tài liệu.');
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    await sendDocumentFile(res, doc, false);
  });

  function userRow(user: User) {
    return { ...publicUser(user), email: user.email, role: user.role || 'student', status: accountState(user.status), createdAt: user.createdAt };
  }
  router.get('/admin/users', async (req, res) => {
    await requireAdmin(req);
    const query = z.object({ ...paging, status: z.enum(accountStates).optional(), role: z.enum(['student', 'admin']).optional() }).parse(req.query);
    const { role, status, q, limit, order } = query;
    const criteria: mongoose.FilterQuery<User>[] = [accountMatch(status), (await adminScope(req.query)).users];
    if (role) criteria.push(role === 'student' ? { $or: [{ role }, { role: null }] } : { role });
    if (q) {
      const regex = matchText(q);
      criteria.push({ $or: [{ name: regex }, { email: regex }, ...idFilter(q, 'ND')] });
    }
    const filter = { $and: criteria };
    const legacy = !Object.keys(req.query).length;
    const [rows, total] = await Promise.all([
      models.users.find(filter).select('-password -saved').sort({ createdAt: sortBy(order), _id: sortBy(order) }).skip(offset(query)).limit(legacy ? 100 : limit),
      models.users.countDocuments(filter),
    ]);
    const users = rows.map(userRow);
    res.json(legacy ? users : { rows: users, total });
  });
  router.get('/admin/users/:id', async (req, res) => {
    await requireAdmin(req);
    const id = objectId.parse(req.params.id);
    const user = await models.users.findById(id).select('-password -saved') || fail(404, 'Không tìm thấy người dùng.');
    const [posts, deals, reviews] = await Promise.all([
      models.docs.countDocuments({ owner: id }),
      models.deals.countDocuments({ status: 'completed', $or: [{ buyer: id }, { seller: id }] }),
      models.reviews.aggregate<{ average: number; count: number }>([{ $match: { to: id } }, { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } }]),
    ]);
    res.json({ ...userRow(user), major: privateUser(user).major, points: user.points, posts, deals, rating: reviews[0]?.average, reviewCount: reviews[0]?.count ?? 0 });
  });
  router.patch('/admin/users/:id/status', async (req, res) => {
    const admin = await requireAdmin(req);
    const id = objectId.parse(req.params.id);
    const { status, reason } = z.object({ status: z.enum(accountStates), reason: z.string().trim().min(1).max(500) }).parse(req.body);
    await mongoose.connection.transaction(async session => {
      const user = await models.users.findById(id).session(session) || fail(404, 'Không tìm thấy người dùng.');
      if (user.role === 'admin') return fail(403, 'Không thể thay đổi trạng thái của quản trị viên.');
      if (accountState(user.status) === status) return;
      if (status === 'locked' && await models.deals.exists({ status: { $in: ['requested', 'scheduled', 'waiting'] }, $or: [{ buyer: id }, { seller: id }] }).session(session)) {
        return fail(409, 'Tài khoản còn giao dịch đang tiến hành. Có thể hạn chế trong lúc chờ giao dịch kết thúc.');
      }
      user.status = status;
      await user.save({ session });
      if (status === 'locked') await models.tokens.deleteMany({ user: id }, { session });
      await audit(admin.id, id, 'user', status, reason, session);
    });
    if (status === 'locked') disconnectRealtime(req, { userId: id });
    res.json({ ok: true });
  });

  router.get('/admin/reports', async (req, res) => {
    await requireAdmin(req);
    const query = z.object({ ...paging, status: z.enum(['pending', 'reviewing', 'resolved']).default('pending'),
      priority: z.enum(['high', 'normal']).optional() }).parse(req.query);
    const { status, q, priority, limit, order } = query;
    const criteria: mongoose.FilterQuery<InstanceType<typeof models.reports>>[] = [{ status }, (await adminScope(req.query)).reports];
    if (priority) criteria.push({ reason: priority === 'high' ? highPriority : { $not: highPriority } });
    if (q) {
      const regex = matchText(q);
      const ids = await models.docs.find({ title: regex }).distinct('_id');
      criteria.push({ $or: [{ reason: regex }, { description: regex }, { doc: { $in: ids.map(String) } },
        ...idFilter(q, 'BC')] });
    }
    const filter = { $and: criteria };
    const legacy = !Object.keys(req.query).length;
    const [reports, total] = await Promise.all([
      models.reports.find(filter).select(legacy ? '' : '-image').sort({ createdAt: sortBy(order), _id: sortBy(order) }).skip(offset(query)).limit(legacy ? 50 : limit),
      models.reports.countDocuments(filter),
    ]);
    const docs = await models.docs.find({ _id: { $in: reports.map(report => report.doc).filter(Boolean) } }).select('title');
    const titles = new Map(docs.map(doc => [doc.id, doc.title]));
    const rows = reports.map(report => ({ id: report.id, title: titles.get(report.doc!) || 'Tài liệu không còn tồn tại',
      reason: report.reason, description: report.description, status: report.status, createdAt: report.createdAt,
      priority: highPriority.test(report.reason || '') ? 'high' : 'normal', image: report.image }));
    res.json(legacy ? rows : { rows, total });
  });
  router.get('/admin/reports/:id', async (req, res) => {
    await requireAdmin(req);
    const report = await models.reports.findById(objectId.parse(req.params.id)) || fail(404, 'Không tìm thấy báo cáo.');
    const [reporter, doc] = await Promise.all([models.users.findById(report.user), models.docs.findById(report.doc)]);
    res.json({ ...report.toObject(), id: report.id, reporter: reporter && publicUser(reporter),
      title: doc?.title || 'Tài liệu không còn tồn tại', document: doc && await serializeDoc(doc),
      priority: highPriority.test(report.reason || '') ? 'high' : 'normal' });
  });
  async function resolveReport(req: Request, res: Response, legacy = false) {
    const admin = await requireAdmin(req);
    const id = objectId.parse(req.params.id);
    const input = legacy ? { action: 'dismiss', note: '' } :
      z.object({ action: z.enum(['review', 'dismiss', 'remove']), note }).parse(req.body);
    if (input.action === 'remove' && !input.note) return fail(400, 'Hãy ghi lý do gỡ bài đăng.');
    const cancelled = await mongoose.connection.transaction(async session => {
      const filter = { _id: id, status: input.action === 'review' ? 'pending' : { $in: ['pending', 'reviewing'] } };
      const change = input.action === 'review' ? { status: 'reviewing' } : {
        status: 'resolved', resolution: input.action, note: input.note, resolvedAt: new Date(),
      };
      const report = await models.reports.findOneAndUpdate(filter, change, { session }) || fail(409, 'Báo cáo đã được xử lý.');
      if (input.action === 'remove') {
        const doc = await models.docs.findOneAndUpdate({ _id: report.doc, status: 'approved' },
          { $set: { status: 'removed', feedback: input.note } }, { session }) || fail(409, 'Không tìm thấy bài đăng để gỡ.');
        await audit(admin.id, doc.id, 'report', 'remove', input.note, session);
      }
      await audit(admin.id, report.id, 'report', input.action, input.note, session);
      return input.action === 'remove' ? cancelRemovedListing(report.doc!, session) : [];
    });
    for (const deal of cancelled) notify(req, [deal.buyer, deal.seller], 'deal:changed', deal.id);
    res.json({ ok: true });
  }
  router.post('/admin/reports/:id/decision', (req, res) => resolveReport(req, res));
  router.post('/admin/reports/:id/resolve', (req, res) => resolveReport(req, res, true));

  router.get('/admin/overview', async (req, res) => {
    await requireAdmin(req);
    const scope = await adminScope(req.query);
    const { from: today } = dateWindow({},1);
    const [users, restricted, locked, approved, pending, pendingToday, revision, reports, reviewing, high, timeline] = await Promise.all([
      models.users.countDocuments(scope.users), models.users.countDocuments({ ...scope.users, status: 'restricted' }), models.users.countDocuments({ ...scope.users, status: 'locked' }),
      models.docs.countDocuments({ ...scope.posts, status: 'approved' }), models.docs.countDocuments({ ...scope.posts, status: 'pending' }),
      models.docs.countDocuments({ ...scope.posts, status: 'pending', $or: [{ submittedAt: { $gte: today } }, { submittedAt: null, createdAt: { $gte: today } }] }),
      models.docs.countDocuments({ ...scope.posts, status: 'revision' }), models.reports.countDocuments({ ...scope.reports, status: 'pending' }),
      models.reports.countDocuments({ ...scope.reports, status: 'reviewing' }),
      models.reports.countDocuments({ ...scope.reports, status: { $in: ['pending', 'reviewing'] }, reason: highPriority }),
      req.query.trend === '1' ? activity(scope) : undefined,
    ]);
    res.json({ timeline, users, active: users - restricted - locked, restricted, locked, approved, pending, pendingToday, revision, reports, reviewing, high, categories: listingCategories });
  });

  router.get('/admin/stats', async (req, res) => {
    await requireAdmin(req);
    const {from,to,days,timeZone}=dateWindow(req.query,7);
    if (!days) return fail(400,'Chọn khoảng thời gian thống kê.');
    const previous = new Date(from.getTime() - days * day);
    const range = { $gte: previous, $lt: to };
    const perDay = (field: string) => ({ $dateToString: { format: '%Y-%m-%d', date: '$' + field, timezone: timeZone } });
    type Counts = { _id: string; count: number };
    const [members, posts, opens, resolved, categories, bySchool, metrics] = await Promise.all([
      models.users.aggregate<Counts>([{ $match: { createdAt: range } }, { $group: { _id: perDay('createdAt'), count: { $sum: 1 } } }]),
      models.docs.aggregate<Counts>([{ $match: { approvedAt: range } }, { $group: { _id: perDay('approvedAt'), count: { $sum: 1 } } }]),
      models.opens.aggregate<Counts>([{ $match: { createdAt: range } }, { $group: { _id: perDay('createdAt'), count: { $sum: 1 } } }]),
      models.reports.aggregate<Counts>([{ $match: { resolvedAt: range } }, { $group: { _id: perDay('resolvedAt'), count: { $sum: 1 } } }]),
      models.docs.aggregate<Counts>([{ $match: { approvedAt: { $gte: from, $lt: to }, type: { $in: listingTypes } } },
        { $group: { _id: listingCategoryExpression, count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } }]),
      models.users.aggregate<{ _id: { schoolId?: string; name?: string; region?: string }; members: number; posts: number }>([
        { $project: { schoolId: 1, customSchool: 1, region: 1, createdAt: 1, userId: { $toString: '$_id' } } },
        { $lookup: { from: models.docs.collection.name, localField: 'userId', foreignField: 'owner', pipeline: [
          { $match: { approvedAt: { $gte: from, $lt: to } } }, { $count: 'total' },
        ], as: 'approved' } },
        { $group: { _id: { schoolId: '$schoolId', name: '$customSchool', region: { $cond: ['$customSchool', '$region', null] } }, members: { $sum: { $cond: [{ $and: [{ $gte: ['$createdAt', from] }, { $lt: ['$createdAt', to] }] }, 1, 0] } },
          posts: { $sum: { $ifNull: [{ $arrayElemAt: ['$approved.total', 0] }, 0] } } } },
      ]),
      models.reports.aggregate<{ hours: number }>([{ $match: { resolvedAt: { $gte: from, $lt: to }, createdAt: { $type: 'date' } } },
        { $group: { _id: null, hours: { $avg: { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000] } } } }]),
    ]);
    const approvedCount = posts.filter(row => row._id >= new Intl.DateTimeFormat('sv-SE', { timeZone }).format(from)).reduce((sum, row) => sum + row.count, 0);
    const approvedAfterRevision = await models.docs.countDocuments({ approvedAt: { $gte: from, $lt: to }, revisions: { $gt: 0 } });
    const format = new Intl.DateTimeFormat('sv-SE', { timeZone });
    const key = format.format(from);
    const stat = (rows: Counts[]) => ({
      count: rows.filter(row => row._id >= key).reduce((sum, row) => sum + row.count, 0),
      previous: rows.filter(row => row._id < key).reduce((sum, row) => sum + row.count, 0),
    });
    const lookup = (rows: Counts[]) => new Map(rows.map(row => [row._id, row.count]));
    const memberByDate = lookup(members), postByDate = lookup(posts);
    // Avoid allocating empty rows for very long historical ranges.
    const timeline = days > 3660 ? [...new Set([...memberByDate.keys(),...postByDate.keys()])]
      .filter(date=>date>=key).sort().map(date=>({date,members:memberByDate.get(date)??0,posts:postByDate.get(date)??0}))
      : Array.from({ length: days }, (_, i) => {
      const date = format.format(new Date(from.getTime() + i * day));
      return { date, members: memberByDate.get(date) ?? 0, posts: postByDate.get(date) ?? 0 };
    });
    res.json({ from, to, members: stat(members), posts: stat(posts), opens: stat(opens), resolved: stat(resolved), timeline,
      categories: categories.map(row => ({ name: row._id, count: row.count })),
      schools: bySchool.map(row => ({ name: findSchool(row._id.schoolId)?.name || [row._id.name, row._id.region].filter(Boolean).join(' · ') || 'Trường chưa xác định', members: row.members, posts: row.posts })),
      averageHours: metrics[0]?.hours ?? null, firstApproval: approvedCount ? Math.max(0, approvedCount - approvedAfterRevision) / approvedCount : null,
    });
  });
  return router;
}
