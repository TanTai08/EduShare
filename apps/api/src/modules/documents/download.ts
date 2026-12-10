import type { Response } from 'express';
import { documentFileTypes, type DocumentFileFormat } from '../../../../../packages/contracts/index.js';
import { documentBytes } from '../media/storage.js';

export async function sendDocumentFile(res: Response, doc: Parameters<typeof documentBytes>[0] & { fileName?: string | null },
  download: boolean) {
  const format: DocumentFileFormat = doc.fileFormat ?? 'pdf';
  const bytes = await documentBytes(doc);
  if (download || format !== 'pdf') res.attachment(doc.fileName || ('tai-lieu.' + format));
  else res.set('Content-Disposition', 'inline');
  res.set({ 'Content-Type': documentFileTypes[format], 'X-Content-Type-Options': 'nosniff' });
  res.send(bytes);
}
