import { createHash, randomUUID } from 'node:crypto';
import { fail } from '../../middlewares/errors.js';

function configuration() {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  return cloud && /^[a-z0-9_-]+$/i.test(cloud) && key && secret ? { cloud, key, secret } : undefined;
}

export async function storeMedia(data: string | undefined, kind: 'image' | 'raw') {
  const config = configuration();
  if (!data || !config) return undefined;
  const publicId = 'edushare/' + randomUUID() + (kind === 'raw' ? '.pdf' : '');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHash('sha256').update('public_id=' + publicId + '&timestamp=' + timestamp + config.secret).digest('hex');
  const body = new FormData();
  body.append('file', data);
  body.append('public_id', publicId);
  body.append('timestamp', timestamp);
  body.append('api_key', config.key);
  body.append('signature', signature);
  const response = await fetch('https://api.cloudinary.com/v1_1/' + config.cloud + '/' + kind + '/upload', {
    method: 'POST', body, signal: AbortSignal.timeout(15000),
  }).catch(() => fail(502, 'Không thể kết nối kho lưu trữ.'));
  if (!response.ok) return fail(502, 'Kho lưu trữ chưa nhận được tệp.');
  const result = await response.json() as { secure_url?: string };
  if (!result.secure_url || !officialAsset(result.secure_url, config.cloud, kind)) return fail(502, 'Kho lưu trữ trả về địa chỉ tệp không hợp lệ.');
  return result.secure_url;
}

function officialAsset(value: string, cloud: string, kind: string) {
  const url = URL.parse(value);
  return url?.origin === 'https://res.cloudinary.com' && url.pathname.startsWith('/' + cloud + '/' + kind + '/upload/');
}

export async function pdfBytes(doc: { pdf?: Buffer | null; storedPdfUrl?: string | null }) {
  if (doc.pdf) return Buffer.from(doc.pdf);
  const url = doc.storedPdfUrl;
  const config = configuration();
  if (!url || !config || !officialAsset(url, config.cloud, 'raw')) return fail(422, 'Tính năng này cần tệp PDF tải trực tiếp lên EduShare.');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) })
    .catch(() => fail(502, 'Không thể đọc PDF từ kho lưu trữ.'));
  if (!response.ok || !response.body) return fail(502, 'Không thể đọc PDF từ kho lưu trữ.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 3_200_000) return fail(422, 'Tệp PDF vượt quá dung lượng cho phép.');
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
