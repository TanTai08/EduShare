// Dọn các tệp Word gốc sau khi chuyển đổi tài liệu.
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import mongoose from 'mongoose';
import { documentFileFormat, hasPdfHeader, pdfUploadMaxBytes } from '../../../../packages/contracts/index.js';
import { HttpError } from '../middlewares/errors.js';
import { models } from '../models.js';
import { isWordFormat, readingPdfBytes } from '../modules/documents/reading-pdf.js';
import { destroyManagedWordAsset, managedWordAsset } from '../modules/media/storage.js';

const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error('Đặt MONGODB_URI trong apps/api/.env.');

const { values: { apply, id, 'word-file': wordFile, sha256 } } = parseArgs({
  options: {
    apply: { type: 'boolean' }, id: { type: 'string' },
    'word-file': { type: 'string' }, sha256: { type: 'string' },
  },
});
if (id !== undefined && !/^[a-f0-9]{24}$/i.test(id)) throw new Error('ID bài đăng không hợp lệ.');
if ((wordFile !== undefined || sha256 !== undefined) && (!apply || !id || !wordFile || !sha256 || !/^[a-f0-9]{64}$/i.test(sha256))) {
  throw new Error('Dùng --apply --id <ID bài> --word-file <tệp Word gốc> --sha256 <mã kiểm tra gốc>.');
}
const target = id ? { _id: id } : {};
let localWord: Buffer | undefined;
if (wordFile) {
  const metadata = await stat(wordFile).catch(() => undefined);
  if (!metadata?.isFile() || metadata.size < 1 || metadata.size > pdfUploadMaxBytes) {
    throw new Error('Không tìm thấy tệp Word hoặc tệp vượt giới hạn tải lên.');
  }
  localWord = await readFile(wordFile);
  if (localWord.length > pdfUploadMaxBytes || createHash('sha256').update(localWord).digest('hex') !== sha256?.toLowerCase()) {
    throw new Error('Tệp Word không trùng bản gốc đã kiểm tra.');
  }
}
const totals = { wordListings: 0, converted: 0, eligible: 0, skipped: 0, deleted: 0, failed: 0 };

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
  const wordListings = {
    ...target,
    type: 'digital', status: { $in: ['pending', 'revision', 'approved'] }, fileFormat: { $in: ['doc', 'docx'] },
    fileUrl: { $in: [null, ''] }, $or: [{ pdf: { $type: 'binData' } }, { storedPdfUrl: { $type: 'string' } }],
  };
  totals.wordListings = await models.docs.countDocuments(wordListings);
  if (apply) {
    for await (const doc of models.docs.find(wordListings).select('+pdf +storedPdfUrl').cursor({ batchSize: 1 })) {
      if (!isWordFormat(doc.fileFormat)) continue;
      try {
        if (localWord && documentFileFormat(wordFile) !== doc.fileFormat) {
          throw new HttpError(422, 'Đuôi tệp Word không khớp định dạng gốc của bài.');
        }
        await readingPdfBytes(doc, localWord);
        totals.converted++;
      } catch (error) {
        totals.failed++;
        const reason = error instanceof HttpError ? error.message : 'Lỗi nội bộ khi chuyển đổi hoặc lưu PDF.';
        console.error('Chuyển Word thất bại', { id: doc.id, title: doc.title, reason });
      }
    }
  }
  const candidates = models.docs.find({
    ...target,
    fileFormat: 'pdf', sourceFileFormat: { $in: ['doc', 'docx'] },
    obsoleteWordUrl: { $type: 'string' }, pdf: { $type: 'binData' },
  }).select('+obsoleteWordUrl +pdf').cursor({ batchSize: 1 });

  for await (const doc of candidates) {
    const asset = doc.obsoleteWordUrl && managedWordAsset(doc.obsoleteWordUrl);
    if (!asset || !doc.pdf || !hasPdfHeader(doc.pdf)) { totals.skipped++; continue; }
    const escapedId = asset.publicId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const assetPath = new RegExp('/' + escapedId + '(?:[?#]|$)', 'i');
    if (await models.docs.exists({ $or: [{ storedPdfUrl: assetPath }, { fileUrl: assetPath }] })) {
      totals.skipped++;
      continue;
    }
    totals.eligible++;
    if (!apply) continue;

    if (!await destroyManagedWordAsset(doc.obsoleteWordUrl!)) {
      totals.failed++;
      console.error('Không thể xóa Word trên Cloudinary', { id: doc.id, title: doc.title });
      continue;
    }
    await models.docs.updateMany({ obsoleteWordUrl: doc.obsoleteWordUrl }, { $unset: { obsoleteWordUrl: 1 } }, { timestamps: false });
    totals.deleted++;
  }
  console.log(apply ? 'Đã xử lý bản Word cũ.' : 'Đã kiểm tra. Không có tệp nào bị xóa.');
  if (!apply && totals.wordListings) console.log('Số tệp đủ điều kiện dọn có thể tăng sau khi chuyển các bài Word còn lại.');
  console.log(totals);
  if (totals.failed) process.exitCode = 1;
} catch {
  console.error('Không thể xử lý bản Word cũ. Hãy kiểm tra kết nối và chạy lại.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
