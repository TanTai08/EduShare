import type { DocumentFileFormat } from '../../../../../packages/contracts/index.js';
import { models } from '../../models.js';
import { documentBytes } from '../media/storage.js';
import { convertWord } from './convert-word.js';

type Document = InstanceType<typeof models.docs>;

export function isWordFormat(format?: DocumentFileFormat | null): format is 'doc' | 'docx' {
  return format === 'doc' || format === 'docx';
}

export function readingFileName(doc: { fileName?: string | null; fileFormat?: DocumentFileFormat | null }) {
  if (!doc.fileName) return 'tai-lieu.pdf';
  return isWordFormat(doc.fileFormat) ? doc.fileName.replace(/\.docx?$/i, '') + '.pdf' : doc.fileName;
}

const pending = new Map<string, Promise<Buffer>>();

export async function readingPdfBytes(doc: Document) {
  const format = doc.fileFormat;
  if (!isWordFormat(format)) return documentBytes(doc);
  const current = pending.get(doc.id);
  if (current) return current;

  // Older listings still point at their original Word file. A separate record keeps
  // one PDF for future reads without rewriting the approved listing or its original.
  const task = (async () => {
    const cached = await models.convertedDocuments.findById(doc.id);
    if (cached?.pdf) return Buffer.from(cached.pdf);
    const pdf = await convertWord(await documentBytes(doc), format);
    const saved = await models.convertedDocuments.findOneAndUpdate({ _id: doc.id }, { $setOnInsert: { pdf } },
      { upsert: true, new: true }).orFail();
    return Buffer.from(saved.pdf!);
  })();
  pending.set(doc.id, task);
  try {
    return await task;
  } finally {
    pending.delete(doc.id);
  }
}
