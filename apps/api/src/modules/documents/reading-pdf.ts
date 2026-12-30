// Chuẩn bị bản PDF để đọc tài liệu trực tuyến.
import mongoose from 'mongoose';
import { hasPdfHeader, type DocumentFileFormat } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';
import { models } from '../../models.js';
import { documentBytes } from '../media/storage.js';
import { convertWord, convertedPdfMaxBytes } from './convert-word.js';
import { buildPdfCover } from './pdf-cover.js';

type Document = InstanceType<typeof models.docs>;

export function isWordFormat(format?: DocumentFileFormat | null): format is 'doc' | 'docx' {
  return format === 'doc' || format === 'docx';
}

export function readingFileName(doc: { fileName?: string | null; fileFormat?: DocumentFileFormat | null }) {
  if (!doc.fileName) return 'tai-lieu.pdf';
  return isWordFormat(doc.fileFormat) ? doc.fileName.replace(/\.docx?$/i, '') + '.pdf' : doc.fileName;
}

const pending = new Map<string, Promise<Buffer>>();

export async function readingPdfBytes(doc: Document, localWord?: Buffer) {
  const format = doc.fileFormat;
  if (!isWordFormat(format)) return documentBytes(doc);
  const current = pending.get(doc.id);
  if (current) return current;

  const task = (async () => {
    const cached = localWord ? undefined : (await models.convertedDocuments.findById(doc.id))?.pdf;
    const pdf = cached && cached.length <= convertedPdfMaxBytes && hasPdfHeader(cached)
      ? Buffer.from(cached)
      : await convertWord(localWord ?? await documentBytes(doc), format);
    const preview = await buildPdfCover(pdf);
    return mongoose.connection.transaction(async session => {
      const unchanged = { _id: doc.id, status: doc.status, updatedAt: doc.updatedAt };
      const saved = await models.docs.updateOne({ ...unchanged, fileFormat: format }, {
        $set: { ...preview, pdf, fileFormat: 'pdf', sourceFileFormat: format, fileName: readingFileName(doc),
          ...(doc.storedPdfUrl && { obsoleteWordUrl: doc.storedPdfUrl }) },
        $unset: { storedPdfUrl: 1 },
      }, { session, timestamps: false });
      if (saved.modifiedCount) {
        await models.convertedDocuments.deleteOne({ _id: doc.id }, { session });
        return pdf;
      }
      const previousConversion = await models.docs.findOne({ ...unchanged, fileFormat: 'pdf', sourceFileFormat: format })
        .select('+pdf').session(session);
      if (previousConversion?.pdf) return Buffer.from(previousConversion.pdf);
      return fail(409, 'Tài liệu vừa thay đổi. Hãy mở lại.');
    });
  })();
  pending.set(doc.id, task);
  try {
    return await task;
  } finally {
    pending.delete(doc.id);
  }
}
