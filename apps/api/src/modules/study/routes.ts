import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { requireStudent, checkParticipation } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId, text } from '../../validation.js';
import { delta } from '../points/service.js';
import { answerPdf, approvedStudyDocument, excerpt, indexPdf, pdfPageCount, prepareStudy, quizSchema, readDocx, renderPdfPage } from './content.js';

import { sendDocumentView, sendViewerAsset } from './document-view.js';

const router = Router();
router.get('/study/viewer-assets/:name', sendViewerAsset);
router.get('/study/viewer-assets/:directory/:name', sendViewerAsset);
router.get(['/study/:id/view', '/study/:id/word-view'], async (req, res) => {
  const id = objectId.parse(req.params.id);
  const page = z.coerce.number().int().min(1).max(150).optional().parse(req.query.page);
  const doc = await models.docs.findOne({
    _id: id, type: 'digital', status: 'approved', fileFormat: { $ne: 'doc' },
  }).select('fileFormat fileName fileUrl');
  if (!doc?.fileName || doc.fileUrl) return fail(404, 'Không tìm thấy tệp đã duyệt.');
  sendDocumentView(res, id, doc.fileFormat === 'docx' ? 'docx' : 'pdf', page ?? 1);
});
router.get('/study/:id/pages/:page', async (req, res) => {
  const doc = objectId.parse(req.params.id);
  const page = z.coerce.number().int().min(1).max(150).parse(req.params.page);
  const bytes = await renderPdfPage(doc, page);
  res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=60', 'X-Content-Type-Options': 'nosniff' }).send(bytes);
});
router.get('/study/:id/page-count', async (req, res) => {
  res.json({ pageCount: await pdfPageCount(objectId.parse(req.params.id)) });
});
router.get('/study/:id/text-pages', async (req, res) => {
  res.json(await readDocx(objectId.parse(req.params.id)));
});
router.get('/study/:id/info', async (req, res) => {
  await requireStudent(req);
  const data = await indexPdf(objectId.parse(req.params.id));
  res.json({ pageCount: data.pageCount,
    pages: data.pages.flatMap(item => item.text && item.page ? [{ page: item.page, excerpt: excerpt(item.text) }] : []),
  });
});
router.get('/study/:id', async (req, res) => {
  await requireStudent(req);
  const result = await prepareStudy(objectId.parse(req.params.id));
  res.json({ ...result, quiz: result.quiz.map(({ question, options }) => ({ question, options })) });
});
router.post('/study/:id/ask', async (req, res) => {
  await requireStudent(req);
  const { question } = z.object({ question: text(1000) }).parse(req.body);
  res.json(await answerPdf(objectId.parse(req.params.id), question));
});
router.post('/study/:id/quiz', async (req, res) => {
  const user = await requireStudent(req);
  checkParticipation(user);
  const id = objectId.parse(req.params.id);
  const { answers } = z.object({ answers: z.array(z.number().int().min(0).max(3)).length(3) }).parse(req.body);
  await approvedStudyDocument(id);
  const indexed = await models.study.findOne({ doc: id });
  const quiz = quizSchema.safeParse(indexed?.quiz);
  if (!quiz.success) return fail(409, 'Quiz chưa sẵn sàng.');
  const key = 'study-quiz:' + user.id + ':' + id;
  let awarded = false;
  try {
    awarded = await mongoose.connection.transaction(async session => {
      if (await models.points.exists({ key }).session(session)) return false;
      await delta(user.id, key, 5, 'Hoàn thành quiz học liệu', session);
      return true;
    });
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  const results = quiz.data.map(({ answer, explanation, page }, index) => ({ correct: answers[index] === answer, answer, explanation, page }));
  res.json({ score: results.filter(item => item.correct).length, awarded, results });
});
export default router;
