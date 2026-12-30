// Xử lý yêu cầu tải tệp tài liệu về thiết bị.
import type { Response } from 'express';
import type { models } from '../../models.js';
import { readingFileName, readingPdfBytes } from './reading-pdf.js';

export async function sendDocumentFile(res: Response, doc: InstanceType<typeof models.docs>, download: boolean) {
  const bytes = await readingPdfBytes(doc);
  if (download) res.attachment(readingFileName(doc));
  else res.set('Content-Disposition', 'inline');
  res.set({ 'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff' });
  res.send(bytes);
}
