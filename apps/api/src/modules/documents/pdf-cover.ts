// Tạo ảnh bìa từ trang đầu tài liệu PDF.
import { PDFParse } from 'pdf-parse';
import { models } from '../../models.js';
import { pdfBytes } from '../media/storage.js';

let activeCovers = 0;
const maxCoverBytes = 160_000;

export async function buildPdfCover(bytes: Buffer) {
  if (activeCovers >= 2) return undefined;
  activeCovers++;
  let parser: PDFParse | undefined;
  let pageCount: number | undefined;
  try {
    const reader = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false, maxImageSize: 16_000_000 });
    parser = reader;
    const info = await reader.getInfo({ partial: [1], parsePageInfo: true });
    pageCount = info.total || undefined;
    const first = info.pages[0];
    if (!first?.width || !first.height) return { pdfPageCount: pageCount, hasPdfThumbnail: false };
    const aspect = first.width / first.height;
    const width = Math.floor(Math.min(280, 400 * aspect));
    if (!Number.isFinite(width) || width < 1) return { pdfPageCount: pageCount, hasPdfThumbnail: false };
    const render = async (desiredWidth: number) => (await reader.getScreenshot({
      partial: [1], desiredWidth, imageBuffer: true, imageDataUrl: false,
    })).pages[0]?.data;
    let image = await render(width);
    if (image && image.length > maxCoverBytes) {
      const smallerWidth = Math.floor(Math.min(width - 1, Math.sqrt(32_000 * aspect)));
      if (smallerWidth > 0) image = await render(smallerWidth);
    }
    if (!image?.length || image.length > maxCoverBytes) return { pdfPageCount: pageCount, hasPdfThumbnail: false };
    return { pdfPageCount: pageCount, hasPdfThumbnail: true, pdfThumbnail: Buffer.from(image) };
  } catch {
    return { pdfPageCount: pageCount, hasPdfThumbnail: false };
  } finally {
    try { await parser?.destroy(); } catch { /* The original PDF remains available. */ }
    activeCovers--;
  }
}

export async function updatePdfCovers(sourceFileFormat?: 'docx') {
  const missingCover = {
    type: 'digital', status: { $in: ['approved', 'pending', 'revision'] }, hasPdfThumbnail: { $ne: true }, fileFormat: { $nin: ['doc', 'docx'] },
    ...(sourceFileFormat && { sourceFileFormat }),
    $or: [{ pdf: { $exists: true, $ne: null } }, { storedPdfUrl: { $type: 'string' } }],
  };
  const candidates = models.docs.find(missingCover).select('updatedAt fileFormat +pdf +storedPdfUrl').cursor({ batchSize: 1 });
  let updated = 0;
  let skipped = 0;
  for await (const doc of candidates) {
    const bytes = await pdfBytes(doc).catch(() => undefined);
    const cover = bytes && await buildPdfCover(bytes);
    if (!cover?.hasPdfThumbnail) { skipped++; continue; }
    const result = await models.docs.updateOne({
      ...missingCover, _id: doc._id, updatedAt: doc.updatedAt,
    }, { $set: cover }, { timestamps: false });
    updated += result.modifiedCount;
  }
  return { updated, skipped };
}
