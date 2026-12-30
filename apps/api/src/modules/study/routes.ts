// Cung cấp API đọc trang, lấy thông tin và tóm tắt tài liệu.
import { Router } from 'express';
import { z } from 'zod';
import { models } from '../../models.js';
import { requireStudent } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { objectId } from '../../validation.js';
import { excerpt, indexPdf, pdfPageCount, prepareStudy, renderPdfPage } from './content.js';

import { sendDocumentView, sendViewerAsset } from './document-view.js';

const router = Router();
router.get('/study/viewer-assets/:name', sendViewerAsset);
router.get('/study/viewer-assets/:directory/:name', sendViewerAsset);
router.get(['/study/:id/view', '/study/:id/word-view'], async (req, res) => {
  const id = objectId.parse(req.params.id);
  const page = z.coerce.number().int().min(1).max(150).optional().parse(req.query.page);
  const doc = await models.docs.findOne({
    _id: id, type: 'digital', status: 'approved',
  }).select('fileName fileUrl');
  if (!doc?.fileName || doc.fileUrl) return fail(404, 'Không tìm thấy tệp đã duyệt.');
  sendDocumentView(res, id, page ?? 1);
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
  const { pages, pageCount } = await indexPdf(objectId.parse(req.params.id));
  res.json({ pages, pageCount });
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
  res.json(result);
});

export default router;
