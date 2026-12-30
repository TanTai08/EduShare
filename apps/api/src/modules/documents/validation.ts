// Kiểm tra các trường thông tin khi đăng hoặc chỉnh sửa tài liệu.
import { z } from 'zod';
import {
  documentFileFormat, isListingPdfUrl, listingCategory, listingPriceError, listingTextError,
  hasPdfHeader, pdfHeaderSearchBytes, pdfListingCategory, pdfUploadMaxBase64, pdfUploadMaxBytes, pdfUploadMaxMb, publishedListingTypes, type ListingTextField,
} from '../../../../../packages/contracts/index.js';
import { image, text } from '../../validation.js';

function listingText(key: ListingTextField) {
  const required = listingTextError(key, '');
  return z.string({ required_error: required, invalid_type_error: required }).trim().superRefine((value, ctx) => {
    const message = listingTextError(key, value);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });
}
const url = z.string().trim().refine(isListingPdfUrl, 'Vui lòng nhập liên kết PDF bắt đầu bằng HTTPS hợp lệ.');
const base64File = z.string().max(pdfUploadMaxBase64, `Tệp vượt quá ${pdfUploadMaxMb} MB.`)
  .refine(value => value.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value), 'Tệp đính kèm không hợp lệ.')
  .refine(value => Buffer.byteLength(value, 'base64') <= pdfUploadMaxBytes, `Tệp vượt quá ${pdfUploadMaxMb} MB.`);

const wordSignature = Buffer.from('d0cf11e0a1b11ae1', 'hex');
const wordStreamName = Buffer.from('WordDocument\0', 'utf16le');
function matchesFile(data: string, format: ReturnType<typeof documentFileFormat>) {
  if (format === 'pdf') {
    return hasPdfHeader(Buffer.from(data.slice(0, Math.ceil(pdfHeaderSearchBytes / 3) * 4), 'base64'));
  }
  const bytes = Buffer.from(data, 'base64');
  if (format === 'doc') return bytes.subarray(0, 8).equals(wordSignature) && bytes.includes(wordStreamName);
  if (format === 'docx') {
    return bytes.subarray(0, 4).equals(Buffer.from('504b0304', 'hex'))
      && bytes.includes('[Content_Types].xml') && bytes.includes('word/document.xml');
  }
  return false;
}

export const listingInput = (retainingFile = false) => z.object({
  title: listingText('title'), subject: listingText('subject'),
  category: z.string().max(70).optional(), description: listingText('description').default(''),
  type: z.enum(publishedListingTypes, { errorMap: () => ({ message: 'Chọn File miễn phí, Đổi điểm hoặc Bán VNĐ.' }) }),
  price: z.number({ invalid_type_error: 'Giá bán hoặc số điểm phải là số.' }).default(0),
  cover: image.optional(), condition: text(180).optional(), fileUrl: url.optional(),
  fileName: text(160).optional(),
  pdf: base64File.optional(),
  file: base64File.optional(),
}).superRefine(({ type, price, fileUrl, pdf, file, fileName, category }, ctx) => {
  if (type === 'digital') {
    if (price !== 0) ctx.addIssue({ code: 'custom', path: ['price'], message: 'Tài liệu tải miễn phí phải có giá bằng 0.' });
    if (!retainingFile && !fileUrl && !pdf && !file) ctx.addIssue({ code: 'custom', path: ['fileUrl'], message: 'Vui lòng chọn tệp PDF, DOC hoặc DOCX.' });
    if (file && pdf) ctx.addIssue({ code: 'custom', path: ['file'], message: 'Chỉ tải một tệp cho mỗi bài đăng.' });
    if (pdf && !matchesFile(pdf, 'pdf')) ctx.addIssue({ code: 'custom', path: ['pdf'], message: 'Tệp đính kèm không phải PDF hợp lệ.' });
    if (file && !matchesFile(file, documentFileFormat(fileName))) ctx.addIssue({ code: 'custom', path: ['file'], message: 'Nội dung tệp không khớp định dạng PDF, DOC hoặc DOCX.' });
    return;
  }
  if (category?.trim().toLowerCase() === pdfListingCategory.toLowerCase()) {
    ctx.addIssue({ code: 'custom', path: ['category'], message: 'Chọn Sách & giáo trình hoặc Tài liệu photo cho bài bản in.' });
  }
  const priceError = listingPriceError(type, price, category);
  if (priceError) ctx.addIssue({ code: 'custom', path: ['price'], message: priceError });
  if (fileUrl || pdf || file) ctx.addIssue({ code: 'custom', path: ['fileUrl'], message: 'Tệp đính kèm chỉ dùng cho tài liệu tải miễn phí.' });
}).transform(doc => ({ ...doc, category: listingCategory(doc.type, doc.category) }));

export const listing = listingInput();
