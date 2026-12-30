// Lưu, đọc và xóa ảnh hoặc tệp tài liệu trên hệ thống lưu trữ và Cloudinary.
import { imageSize } from 'image-size';
import { loadImage } from '@napi-rs/canvas';
import { createHash, randomUUID } from 'node:crypto';
import { documentFileTypes, pdfUploadMaxBytes, pdfUploadMaxMb, type DocumentFileFormat } from '../../../../../packages/contracts/index.js';
import { convertedPdfMaxBytes, convertedPdfMaxMiB } from '../documents/convert-word.js';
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

function uploadErrorCategory(status: number, providerMessage: unknown) {
  const message = typeof providerMessage === 'string' ? providerMessage : '';
  if (/api[_ ]?key|invalid signature|not authorized|not allowed to access|unknown cloud/i.test(message) || status === 401) return 'credentials';
  if (/file (size|too large)|maximum (file )?size/i.test(message) || status === 413) return 'size';
  if (/format|file type|resource type|delivery type|invalid image|unsupported/i.test(message)) return 'format';
  if (status === 403) return 'permissions';
  if (status === 429) return 'rate-limit';
  return 'other';
}

function deniedUploadReason(message: unknown, credentials: readonly string[]) {
  if (typeof message !== 'string') return;
  let safeMessage = message;
  for (const credential of credentials) {
    safeMessage = safeMessage.replaceAll(credential, '[ẩn]');
  }
  return safeMessage.replace(/https?:\/\/\S+/gi, '[url]').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 240) || undefined;
}

function connectionCode(error: unknown) {
  if (!(error instanceof Error)) return 'unknown';
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return 'timeout';
  const cause = error.cause ?? error;
  const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
  return typeof code === 'string' && /^(?:E[A-Z_]+|UND_ERR_[A-Z_]+|CERT_[A-Z_]+)$/.test(code) ? code : 'unknown';
}

// Cloudinary normally decodes uploads. Validate the original before storing it inline on an outage.
async function validCover(data: string | Buffer) {
  if (typeof data !== 'string') return false;
  const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
  try {
    const { type, width, height } = imageSize(bytes);
    if (!type || !['jpg', 'png', 'webp'].includes(type) || width * height > 16_000_000) return false;
    await loadImage(bytes);
    return true;
  } catch {
    return false;
  }
}

export async function storeMedia(data: string | Buffer | undefined, kind: 'image' | 'raw', format: DocumentFileFormat = 'pdf') {
  const config = configuration();
  if (!data || !config) return undefined;
  const privateAsset = kind === 'raw';
  const uploadFailure = async (message: string, category: string, status?: number, reason?: string) => {
    const transient = category === 'connection' || status === 408 || status === 429 || (status ?? 0) >= 500;
    if (!privateAsset && transient && !await validCover(data)) {
      return fail(422, 'Không đọc được ảnh bìa. Hãy chọn ảnh JPG, PNG hoặc WebP hợp lệ, tối đa 16 triệu pixel.');
    }
    const fallback = privateAsset || transient;
    console.warn('Cloudinary upload failed', { kind, ...(privateAsset && { format }), category,
      ...(status !== undefined && { status }), ...(reason && { reason }), ...(fallback && { fallback: 'MongoDB' }) });
    if (!fallback) return fail(502, message);
    // The document routes retain the original cover or file when no URL is returned.
    return undefined;
  };
  const publicId = 'edushare/' + randomUUID() + (privateAsset ? '.' + format : '');
  const parameters: Record<string, string> = { public_id: publicId, timestamp: String(Math.floor(Date.now() / 1000)) };
  if (privateAsset) parameters.type = 'private';
  const body = new FormData();
  if (typeof data === 'string') body.append('file', data);
  else body.append('file', new Blob([new Uint8Array(data)], { type: documentFileTypes[format] }), 'document.' + format);
  for (const [key, value] of Object.entries(parameters)) body.append(key, value);
  body.append('api_key', config.key);
  const signature = sign(parameters, config.secret);
  body.append('signature', signature);
  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloud}/${kind}/upload`, {
      method: 'POST', body, signal: AbortSignal.timeout(privateAsset ? 60000 : 15000),
    });
  } catch (error) {
    return uploadFailure('Không thể kết nối kho lưu trữ.', 'connection', undefined, connectionCode(error));
  }
  const result = await response.json().catch(() => undefined) as
    { secure_url?: unknown; public_id?: unknown; resource_type?: unknown; type?: unknown; error?: { message?: unknown } } | undefined;
  if (!response.ok) {
    const providerMessage = result?.error?.message ?? response.headers.get('x-cld-error');
    const category = uploadErrorCategory(response.status, providerMessage);
    const reason = response.status === 403
      ? deniedUploadReason(providerMessage, [config.key, config.secret, signature])
      : undefined;
    return uploadFailure('Kho lưu trữ chưa nhận được tệp.', category, response.status, reason);
  }
  if (privateAsset) {
    if (!result || result.error || result.public_id !== publicId || result.resource_type !== 'raw' || result.type !== 'private') {
      return uploadFailure('Kho lưu trữ trả về thông tin tệp không hợp lệ.', 'invalid-response', response.status, 'private-asset-metadata');
    }
    // Store an asset reference. Reading private files signs an API request using the public ID.
    return `https://res.cloudinary.com/${config.cloud}/raw/private/${publicId}`;
  }
  if (typeof result?.secure_url !== 'string' || !officialAsset(result.secure_url, config.cloud, 'image', 'upload')) {
    return uploadFailure('Kho lưu trữ trả về địa chỉ tệp không hợp lệ.', 'invalid-response', response.status);
  }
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

export function managedWordAsset(value: string) {
  const config = configuration();
  if (!config) return;
  for (const type of ['private', 'upload'] as const) {
    const path = officialAsset(value, config.cloud, 'raw', type);
    const publicId = path && privateAssetId(path);
    if (publicId && /\.docx?$/i.test(publicId)) return { publicId, type };
  }
}

export async function destroyManagedWordAsset(value: string) {
  const config = configuration();
  const asset = managedWordAsset(value);
  if (!config || !asset) return false;
  const parameters = { public_id: asset.publicId, type: asset.type, invalidate: 'true',
    timestamp: String(Math.floor(Date.now() / 1000)) };
  const body = new URLSearchParams({ ...parameters, api_key: config.key, signature: sign(parameters, config.secret) });
  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloud}/raw/destroy`, {
    method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(15000),
  }).catch(() => undefined);
  const result = await response?.json().catch(() => undefined) as { result?: string } | undefined;
  return !!response?.ok && (result?.result === 'ok' || result?.result === 'not found');
}

type StoredDocument = { pdf?: Buffer | null; storedPdfUrl?: string | null; fileFormat?: DocumentFileFormat | null; sourceFileFormat?: 'doc' | 'docx' | null };

export function pdfBytes(doc: StoredDocument) {
  if (doc.fileFormat && doc.fileFormat !== 'pdf') return fail(422, 'Tính năng này chỉ hỗ trợ tài liệu PDF.');
  return documentBytes(doc);
}

async function requestCloudinaryFile(url: string, cloud: string, signal: AbortSignal) {
  const options = { redirect: 'manual', signal } as const;
  const response = await fetch(url, options).catch(() => undefined);
  if (!response || response.status < 300 || response.status >= 400) return response;
  const location = response.headers.get('location');
  const next = location && URL.parse(location, url);
  if (!next || next.origin !== 'https://res.cloudinary.com' || !next.pathname.startsWith(`/${cloud}/raw/`)) {
    await response.body?.cancel().catch(() => undefined);
    return;
  }
  await response.body?.cancel().catch(() => undefined);
  return fetch(next, { redirect: 'error', signal }).catch(() => undefined);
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
  const signal = AbortSignal.timeout(30000);
  let response = await requestCloudinaryFile(url, config.cloud, signal);
  if (publicId && !response?.ok && !signal.aborted) {
    await response?.body?.cancel().catch(() => undefined);
    const signature = createHash('sha256').update(publicId + config.secret).digest('base64url').slice(0, 32);
    const cdn = `https://res.cloudinary.com/${config.cloud}/raw/private/s--${signature}--/v1/${publicId}`;
    response = await requestCloudinaryFile(cdn, config.cloud, signal);
  }
  if (!response?.ok || !response.body) {
    console.warn('Cloudinary document read failed', { status: response?.status, format: doc.fileFormat ?? 'pdf' });
    await response?.body?.cancel().catch(() => undefined);
    return fail(502, unavailable);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const limit = doc.sourceFileFormat ? convertedPdfMaxBytes : pdfUploadMaxBytes;
  try {
    for (;;) {
      const { done, value } = await reader.read().catch(() => fail(502, unavailable));
      if (done) break;
      size += value.byteLength;
      if (size > limit) return fail(422, `Tệp vượt quá ${doc.sourceFileFormat ? convertedPdfMaxMiB + ' MiB' : pdfUploadMaxMb + ' MB'}.`);
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
