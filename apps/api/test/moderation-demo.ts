import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { models } from '../src/models.js';
import { analyze } from '../src/modules/moderation/analysis.js';
import { initial } from '../src/modules/moderation/queue.js';
import type { Vector } from '../src/modules/moderation/scoring.js';
import { pdfListingCategory } from '../../../packages/contracts/index.js';

const live = process.argv.includes('--live');
const cases = [
  ['01-dao-ham', 'Đạo hàm của hàm bậc hai', 'Giải tích'],
  ['01-dao-ham', 'Bài tập tiếp tuyến', 'Giải tích'],
  ['03-lap-trang', 'Tìm kiếm nhị phân', 'Thuật toán'],
  ['04-trang-trang', 'Mô hình dữ liệu quan hệ', 'Cơ sở dữ liệu'],
  ['05-sai-mon', 'Lập trình hướng đối tượng Java', 'Lập trình Java'],
] as const;

test(live ? 'Gemini trực tiếp · chỉ PDF mẫu' : 'Ngoại tuyến · mô phỏng phản hồi Gemini', async t => {
  if (live) assert.ok(process.env.GEMINI_API_KEY?.trim(), 'Thiếu GEMINI_API_KEY trong apps/api/.env');
  // Keep the comparison index in memory. Never connect to MongoDB or publish a post.
  const index: { _id: string; hash: string; terms: Vector }[] = [];
  t.mock.method(models.vectors, 'find', () => ({ lean: async () => index }));
  t.mock.method(models.pdfFingerprints, 'findById', async () => null);
  t.mock.method(models.docs, 'countDocuments', async () => 0);
  for (const [i, [file, title, subject]] of cases.entries()) {
    const pdf = await readFile(new URL('../../../docs/moderation/' + file + '.pdf', import.meta.url));
    const doc = new models.docs({
      pdf, title, subject, fileFormat: 'pdf', type: 'digital', category: pdfListingCategory,
      description: 'Học liệu thực hành môn ' + subject,
    });
    const simulated = async () => ({
      complete: true, content: 0, quality: 0, mismatch: i === 4 ? 95 : 0, issues: [],
    });
    const { result, vector } = await analyze(doc, initial, live ? undefined : simulated);
    assert.ok(vector);
    assert.ok(vector.hash);
    index.push({ _id: doc.id, hash: vector.hash, terms: vector.terms });
    const label = ['Đề xuất duyệt', 'Cần kiểm tra', 'Ưu tiên cao', 'Tạm giữ'][result.priority];
    console.log(title, '·', label, '·', 'score' in result ? result.score + '/100' : 'Chưa có điểm', result.reasons);
    if ('error' in result && result.error) assert.fail(result.reasons.join(' '));
    await t.test(title, () => {
      if (i === 0) assert.equal(result.priority, 0, 'Bài mẫu hợp lệ bị giữ lại');
      if (i === 1) assert.equal(result.priority, 3, 'Bỏ sót tệp trùng');
      if (i === 2) assert.ok(result.repeated?.length, 'Bỏ sót trang lặp');
      if (i === 3) assert.ok(result.sparse?.length, 'Bỏ sót trang ít chữ');
      if (i > 0) assert.ok(result.priority > 0, 'Đề xuất duyệt nhầm bài có rủi ro');
      if (i === 4) assert.ok('scores' in result && result.scores &&
        (result.scores.mismatch >= 50 || result.reasons.some(reason => /tiêu đề|môn học|không khớp|java/i.test(reason))),
        'Chưa phát hiện sai môn');
    });
  }
});
