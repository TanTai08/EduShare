// Xét thưởng EduPoints cho tài liệu PDF được duyệt.
import { createHash } from 'node:crypto';
import type mongoose from 'mongoose';
import { PDFParse } from 'pdf-parse';
import { pdfApprovalPoints, pdfDailyRewardLimit } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';
import { models } from '../../models.js';
import { pdfBytes } from '../media/storage.js';
import { delta, vietnamDayStart } from '../points/service.js';

type Document = InstanceType<typeof models.docs>;
const hash = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');

export function pdfPageFingerprint(text: string) {
  const content = text.normalize('NFKC').toLowerCase().replace(/^\s*\d+\s*$/gm, '');
  const words = content.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  if (words.filter(word => /\p{L}/u.test(word)).length < 12) return undefined;
  return 'page:' + hash(words.join(' '));
}

export async function reviewPdf(doc: Document, verifiedContentPages?: number) {
  if (doc.sourceFileFormat || (doc.fileFormat && doc.fileFormat !== 'pdf') || (!doc.pdf && !doc.storedPdfUrl)) return;
  const bytes = await pdfBytes(doc);
  const parser = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false, maxImageSize: 16_000_000 });
  try {
    const { total } = await parser.getInfo();
    if (total > 150) return fail(422, 'PDF tải lên hỗ trợ tối đa 150 trang. Hãy yêu cầu người đăng chỉnh sửa.');
    const { pages } = await parser.getText();
    const fingerprints = [...new Set(pages.flatMap(({ text }) => pdfPageFingerprint(text) ?? []))];
    if (verifiedContentPages !== undefined && verifiedContentPages > total) {
      return fail(422, 'Số trang học liệu không thể lớn hơn số trang của PDF.');
    }
    if (!fingerprints.length && verifiedContentPages === undefined) {
      return fail(422, 'PDF thiếu lớp chữ đủ để tính điểm. Hãy duyệt riêng và nhập số trang học liệu đã kiểm tra.');
    }
    return {
      file: 'file:' + hash(bytes),
      fingerprints,
      count: verifiedContentPages ?? fingerprints.length,
    };
  } catch (error) {
    if (error instanceof Error && 'status' in error) throw error;
    return fail(422, 'Không đọc được PDF. Hãy yêu cầu người đăng tải lại tệp.');
  } finally {
    await parser.destroy();
  }
}

export async function preparePdfReview() {
  await models.pdfReviewLocks.updateOne({ _id: 'approval' }, { $setOnInsert: { version: 0 } }, { upsert: true });
}

export async function awardPdfApproval(doc: Document, review: Awaited<ReturnType<typeof reviewPdf>>, session: mongoose.ClientSession) {
  if (!review || !doc.owner) return 0;
  await models.pdfReviewLocks.updateOne({ _id: 'approval' }, { $inc: { version: 1 } }, { session });
  const keys = [review.file, ...review.fingerprints];
  const existing = await models.pdfFingerprints.find({ _id: { $in: keys } }).select('_id').session(session).lean();
  const seen = new Set(existing.map(item => item._id));
  if (seen.has(review.file)) return 0;
  const unique = keys.filter(key => !seen.has(key));
  const overlappingPages = keys.length - unique.length;
  const mostlyRepeated = overlappingPages > 0 && overlappingPages * 2 >= review.fingerprints.length;
  const count = mostlyRepeated ? 0 : Math.max(0, review.count - overlappingPages);
  await models.pdfFingerprints.insertMany(unique.map(_id => ({ _id, doc: doc.id })), { session });
  const amount = pdfApprovalPoints(count);
  if (!amount || await models.points.exists({ key: 'document:' + doc.id }).session(session)) return 0;
  const awarded = await models.points.countDocuments({
    user: doc.owner, rewardKind: 'pdf-approval', createdAt: { $gte: vietnamDayStart() },
  }).session(session);
  if (awarded >= pdfDailyRewardLimit) return 0;
  await delta(doc.owner, 'document:' + doc.id, amount, 'PDF được duyệt · ' + count + ' trang học liệu', session, { rewardKind: 'pdf-approval' });
  return amount;
}
