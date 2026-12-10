import { PDFParse } from 'pdf-parse';
import { models } from '../../models.js';
import { pdfBytes } from '../media/storage.js';

let activeCovers = 0;

export async function buildPdfCover(bytes: Buffer) {
  if (activeCovers >= 2) return undefined;
  activeCovers++;
  let parser: PDFParse | undefined;
  let pageCount: number | undefined;
  try {
    parser = new PDFParse({ data: new Uint8Array(bytes), isEvalSupported: false, maxImageSize: 4_000_000 });
    const info = await parser.getInfo({ partial: [1], parsePageInfo: true });
    pageCount = info.total || undefined;
    const first = info.pages[0];
    if (!first?.width || !first.height) return { pdfPageCount: pageCount, hasPdfThumbnail: false };
    const text = await parser.getText({ partial: [1] });
    if ((text.pages[0]?.text.trim().replace(/\s/g, '').length ?? 0) < 20) {
      return { pdfPageCount: pageCount, hasPdfThumbnail: false };
    }
    const width = Math.min(280, Math.floor(first.width * 400 / first.height));
    if (!Number.isFinite(width) || width < 85) return { pdfPageCount: pageCount, hasPdfThumbnail: false };
    const result = await parser.getScreenshot({ partial: [1], desiredWidth: width, imageBuffer: true, imageDataUrl: false });
    const image = result.pages[0]?.data;
    if (!image?.length || image.length > 160_000) return { pdfPageCount: pageCount, hasPdfThumbnail: false };
    return { pdfPageCount: pageCount, hasPdfThumbnail: true, pdfThumbnail: Buffer.from(image) };
  } catch {
    return { pdfPageCount: pageCount, hasPdfThumbnail: false };
  } finally {
    try { await parser?.destroy(); } catch { /* The original PDF remains available. */ }
    activeCovers--;
  }
}

export async function updatePdfCovers() {
  const candidates = models.docs.find({
    type: 'digital', status: { $in: ['approved', 'pending', 'revision'] }, hasPdfThumbnail: { $exists: false }, fileFormat: { $nin: ['doc', 'docx'] },
    $or: [{ pdf: { $exists: true, $ne: null } }, { storedPdfUrl: { $type: 'string' } }],
  }).select('updatedAt +pdf +storedPdfUrl').cursor({ batchSize: 1 });
  let updated = 0;
  let skipped = 0;
  for await (const doc of candidates) {
    const bytes = await pdfBytes(doc).catch(() => undefined);
    const cover = bytes && await buildPdfCover(bytes);
    if (!cover) { skipped++; continue; }
    const result = await models.docs.updateOne({
      _id: doc._id, updatedAt: doc.updatedAt, hasPdfThumbnail: { $exists: false }, fileFormat: { $nin: ['doc', 'docx'] },
    }, { $set: cover }, { timestamps: false });
    updated += result.modifiedCount;
  }
  return { updated, skipped };
}
