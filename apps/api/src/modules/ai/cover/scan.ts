import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { imageSize } from 'image-size';
import { createWorker, OEM, PSM, type Line, type Worker } from 'tesseract.js';
import { listingTextFields, type CoverSuggestion, type ListingType } from '../../../../../../packages/contracts/index.js';
import { fail, HttpError } from '../../../middlewares/errors.js';
import { prepareCoverImages } from './image.js';
import { normalizeCoverText, predictCoverSubject, type CoverModel } from './classifier.js';

const require = createRequire(import.meta.url);
const langPath = join(dirname(require.resolve('@tesseract.js-data/vie')), '4.0.0_best_int');
const model = JSON.parse(readFileSync(new URL('../../../../assets/cover-model/model.json', import.meta.url), 'utf8')) as CoverModel;
const blankResult: CoverSuggestion = { title: '', subject: '', category: '', description: '' };
let activeScans = 0;

function coverMetadata(lines: Line[], type: ListingType) {
  const readable = lines.map(line => ({
    text: line.text.trim().replace(/\s+/g, ' '),
    confidence: line.confidence,
    top: line.bbox.y0,
    bottom: line.bbox.y1,
    left: line.bbox.x0,
    right: line.bbox.x1,
    height: line.bbox.y1 - line.bbox.y0,
  })).filter(line => line.confidence >= 45 && (line.text.match(/\p{L}/gu)?.length ?? 0) >= 3);
  const candidates = readable.filter(({ text, left, right, height }) => {
    const value = normalizeCoverText(text);
    return height <= (right - left) * 0.9 &&
      !/^(bo giao duc|truong dai hoc|dai hoc |khoa |nha xuat ban|nxb\b|chu bien|tac gia)/.test(value) &&
      !/^(giao trinh|de cuong|bai giang|tap chi|slide)$/.test(value);
  });
  const anchors = candidates.filter(line => line.text.split(' ').length >= 2);
  const largest = anchors.sort((a, b) => b.height * b.confidence - a.height * a.confidence)[0];
  if (!largest) return { result: blankResult, score: 0 };

  const nearby = candidates.filter(line => line.height >= largest.height * 0.62 &&
    Math.abs(line.top - largest.top) <= largest.height * 2.6)
    .sort((a, b) => a.top - b.top || a.left - b.left).slice(0, 3);
  const raw = nearby.map(line => line.text).join(' ');
  const subject = predictCoverSubject(model, raw);
  if (!subject && (raw.match(/\p{L}/gu)?.length ?? 0) < 8) return { result: blankResult, score: 0 };

  const heading = readable.filter(line => line.top <= largest.bottom).map(line => normalizeCoverText(line.text)).join(' ');
  const category = /\bde cuong\b/.test(heading) ? (type === 'digital' ? 'Đề cương PDF' : 'Đề cương bản in')
    : /\bslide\b/.test(heading) ? (type === 'digital' ? 'Slide học tập' : 'Slide bản in')
      : /\bgiao trinh\b/.test(heading) ? 'Giáo trình'
        : /\bbai giang\b/.test(heading) ? 'Bài giảng'
          : type === 'digital' ? 'Tài liệu PDF' : 'Tài liệu bản in';
  const title = (category === 'Giáo trình' && !/^giao trinh\b/.test(normalizeCoverText(raw)) ? 'Giáo trình ' + raw : raw)
    .slice(0, listingTextFields.title.max).trim();
  const excerpt = candidates.filter(line => !nearby.includes(line) && line.top > largest.bottom &&
    line.confidence >= 75 && line.text.length >= 25 && line.text.split(' ').length >= 5)
    .sort((a, b) => a.top - b.top).slice(0, 2).map(line => line.text).join(' ');
  const description = (excerpt || 'Tài liệu “' + title + '”.' + (subject ? ' Môn học: ' + subject + '.' : ''))
    .slice(0, listingTextFields.description.max);
  const score = largest.confidence + (subject ? 24 : 0) + Math.min(nearby.length, 3) * 4;
  return { result: { title, subject, category, description }, score };
}

export async function scanCover(image: string, type: ListingType): Promise<CoverSuggestion> {
  const bytes = Buffer.from(image.slice(image.indexOf(',') + 1), 'base64');
  let dimensions;
  try { dimensions = imageSize(bytes); } catch { return fail(422, 'Không đọc được tệp ảnh. Hãy chọn ảnh JPG, PNG hoặc WebP khác.'); }
  if (!['jpg', 'png', 'webp'].includes(dimensions.type || '')) return fail(422, 'Ảnh phải ở định dạng JPG, PNG hoặc WebP.');
  if (dimensions.width * dimensions.height > 16_000_000) return fail(422, 'Ảnh quá lớn để quét. Hãy giảm độ phân giải ảnh.');
  if (activeScans >= 2) return fail(503, 'Máy chủ đang xử lý ảnh khác. Hãy thử quét lại sau.');
  activeScans++;

  let worker: Worker | undefined;
  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        expired = true;
        reject(new HttpError(503, 'Quét ảnh quá thời gian chờ. Hãy thử ảnh rõ hơn hoặc nhỏ hơn.'));
      }, 20_000);
    });
    const recognition = (async () => {
      const reader = await createWorker('vie', OEM.LSTM_ONLY, { langPath, cacheMethod: 'none', errorHandler: () => {} });
      worker = reader;
      if (expired) { await reader.terminate(); return blankResult; }
      const images = await prepareCoverImages(bytes);
      if (expired) return blankResult;
      async function read(imageBytes: Buffer, mode: PSM) {
        await reader.setParameters({ tessedit_pageseg_mode: mode });
        const { data } = await reader.recognize(imageBytes, {}, { blocks: true });
        return coverMetadata(data.blocks?.flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines)) ?? [], type);
      }
      const full = await read(images.full, PSM.SPARSE_TEXT);
      if (expired) return blankResult;
      const focus = await read(images.focus, PSM.SINGLE_BLOCK);
      return focus.score > full.score ? focus.result : full.result;
    })();
    return await Promise.race([recognition, timeout]);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    return fail(422, 'Bộ đọc ảnh chưa xử lý được ảnh này. Hãy thử ảnh rõ chữ hơn.');
  } finally {
    clearTimeout(timer);
    await worker?.terminate();
    activeScans--;
  }
}
