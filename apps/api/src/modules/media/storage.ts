import { createHash, randomUUID } from 'node:crypto';
import { documentFileTypes, pdfUploadMaxBytes, pdfUploadMaxMb, type DocumentFileFormat } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';

function configuration() {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  const key = process.env.CLOUDINARY_API_KEY;
  const secret = process.env.CLOUDINARY_API_SECRET;
  return cloud && /^[a-z0-9_-]+$/i.test(cloud) && key && secret ? { cloud, key, secret } : undefined;
}

function sign(parameters: Record<string, string>, secret: string) {
  const payload = Object.keys(parameters).sort().map(key => `${key}=${parameters[key]}`).join('&');
  return createHash('sha256').update(payload + secret).digest('hex');
}

export async function storeMedia(data: string | Buffer | undefined, kind: 'image' | 'raw', format: DocumentFileFormat = 'pdf') {
  const config = configuration();
  if (!data || !config) return undefined;
  const privateAsset = kind === 'raw';
  const publicId = 'edushare/' + randomUUID() + (privateAsset ? '.' + format : '');
  const parameters: Record<string, string> = { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
  if (privateAsset) parameters.type = 'private';
  const body = new FormData();
  if (typeof data === 'string') body.append('file', data);
  else body.append('file', new Blob([new Uint8Array(data)], { type: documentFileTypes[format] }), 'document.' + format);
  for (const [key, value] of Object.entries(parameters)) body.append(key, value);
  body.append('api_key', config.key);
  body.append('signature', sign(parameters, config.secret));
  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloud}/${kind}/upload`, {
    method: 'POST', body, signal: AbortSignal.timeout(60000),
  }).catch(() => fail(502, 'Không thể kết nối kho lưu trữ.'));
  if (!response.ok) return fail(502, 'Kho lưu trữ chưa nhận được tệp.');
  const result = await response.json() as { secure_url?: string };
  const path = officialAsset(result.secure_url, config.cloud, kind, privateAsset ? 'private' : 'upload');
  if (!path || (privateAsset && privateAssetId(path) !== publicId)) return fail(502, 'Kho lưu trữ trả về địa chỉ tệp không hợp lệ.');
  return result.secure_url;
}

function officialAsset(value: string | undefined, cloud: string, kind: string, type: string) {
  const url = value ? URL.parse(value) : null;
  const prefix = `/${cloud}/${kind}/${type}/`;
  if (url?.origin === 'https://res.cloudinary.com' && url.pathname.startsWith(prefix)) {
    return url.pathname.slice(prefix.length);
  }
}

function privateAssetId(path: string) {
  return /^(?:v\d+\/)?(edushare\/[a-f0-9-]{36}\.(?:pdf|docx?))$/i.exec(path)?.[1];
}

type StoredDocument = { pdf?: Buffer | null; storedPdfUrl?: string | null; fileFormat?: DocumentFileFormat | null };

export function pdfBytes(doc: StoredDocument) {
  if (doc.fileFormat && doc.fileFormat !== 'pdf') return fail(422, 'Tính năng này chỉ hỗ trợ tài liệu PDF.');
  return documentBytes(doc);
}

export async function documentBytes(doc: StoredDocument) {
  if (doc.pdf) return Buffer.from(doc.pdf);
  const config = configuration();
  const storedUrl = doc.storedPdfUrl;
  if (!storedUrl || !config) return fail(422, 'Không tìm thấy tệp được lưu trên EduShare.');
  const privatePath = officialAsset(storedUrl, config.cloud, 'raw', 'private');
  const publicId = privatePath && privateAssetId(privatePath);
  let url = storedUrl;
  if (publicId) {
    const now = Math.floor(Date.now() / 1000);
    const parameters = { public_id: publicId, type: 'private', timestamp: String(now), expires_at: String(now + 120) };
    const query = new URLSearchParams({ ...parameters, api_key: config.key, signature: sign(parameters, config.secret) });
    url = `https://api.cloudinary.com/v1_1/${config.cloud}/raw/download?${query}`;
  } else if (!officialAsset(storedUrl, config.cloud, 'raw', 'upload')) {
    return fail(422, 'Không tìm thấy tệp được lưu trên EduShare.');
  }
  const unavailable = 'Không thể đọc tệp từ kho lưu trữ.';
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
    .catch(() => fail(502, unavailable));
  if (!response.ok || !response.body) return fail(502, unavailable);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read().catch(() => fail(502, unavailable));
      if (done) break;
      size += value.byteLength;
      if (size > pdfUploadMaxBytes) return fail(422, `Tệp vượt quá ${pdfUploadMaxMb} MB.`);
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
