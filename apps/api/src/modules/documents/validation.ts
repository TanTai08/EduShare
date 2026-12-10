import { z } from 'zod';
import {
  isListingPdfUrl, listingCategory, listingPriceError, listingTextError,
  hasPdfHeader, pdfHeaderSearchBytes, pdfListingCategory, pdfUploadMaxBase64, pdfUploadMaxBytes, pdfUploadMaxMb, publishedListingTypes, type ListingTextField,
} from '../../../../../packages/contracts/index.js';
import { image, text } from '../../validation.js';

function requiredText(key: ListingTextField) {
  const required = listingTextError(key, '');
  return z.string({ required_error: required, invalid_type_error: required }).trim().superRefine((value, ctx) => {
    const message = listingTextError(key, value);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });
}
const url = z.string().trim().refine(isListingPdfUrl, 'Vui lòng nhập liên kết PDF bắt đầu bằng HTTPS hợp lệ.');
export const listing = z.object({
  title: requiredText('title'), subject: requiredText('subject'),
  category: z.string().max(70).optional(), description: requiredText('description'),
  type: z.enum(publishedListingTypes, { errorMap: () => ({ message: 'Chọn PDF miễn phí, Đổi điểm hoặc Bán giá rẻ.' }) }),
  price: z.number({ invalid_type_error: 'Giá bán hoặc số điểm phải là số.' }).default(0),
  cover: image.optional(), condition: text(180).optional(), fileUrl: url.optional(),
  fileName: text(160).optional(),
  pdf: z.string().max(pdfUploadMaxBase64, `Tệp PDF vượt quá ${pdfUploadMaxMb} MB.`)
    .refine(value => value.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value)
      && hasPdfHeader(Buffer.from(value.slice(0, Math.ceil(pdfHeaderSearchBytes / 3) * 4), 'base64')),
      'Tệp đính kèm không phải PDF hợp lệ.')
    .refine(value => Buffer.byteLength(value, 'base64') <= pdfUploadMaxBytes, `Tệp PDF vượt quá ${pdfUploadMaxMb} MB.`).optional(),
}).superRefine(({ type, price, fileUrl, pdf, category }, ctx) => {
  if (type === 'digital') {
    if (price !== 0) ctx.addIssue({ code: 'custom', path: ['price'], message: 'Tài liệu tải miễn phí phải có giá bằng 0.' });
    if (!fileUrl && !pdf) ctx.addIssue({ code: 'custom', path: ['fileUrl'], message: 'Vui lòng chọn tệp PDF hoặc nhập liên kết HTTPS.' });
    return;
  }
  if (category?.trim().toLowerCase() === pdfListingCategory.toLowerCase()) {
    ctx.addIssue({ code: 'custom', path: ['category'], message: 'Chọn Sách & giáo trình hoặc Tài liệu photo cho bài bản in.' });
  }
  const priceError = listingPriceError(type, price, category);
  if (priceError) ctx.addIssue({ code: 'custom', path: ['price'], message: priceError });
  if (fileUrl || pdf) ctx.addIssue({ code: 'custom', path: ['fileUrl'], message: 'Tệp PDF chỉ dùng cho tài liệu tải miễn phí.' });
}).transform(doc => ({ ...doc, category: listingCategory(doc.type, doc.category) }));
