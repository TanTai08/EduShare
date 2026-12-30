// Tạo và lưu tạm ảnh thu nhỏ cho danh sách tài liệu.
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { imageSize } from 'image-size';

// Only transform inline covers. Never fetch remote URLs or modify the original stored image.
const previews = new Map<string, string>();
const pending = new Map<string, Promise<string>>();
const budget = 12 * 1024 * 1024;
let size = 0;

async function resize(cover: string, key: string) {
  const bytes = Buffer.from(cover.slice(cover.indexOf(',') + 1), 'base64');
  const { width, height, type } = imageSize(bytes);
  if (!type || !['jpg', 'png', 'webp'].includes(type) || width * height > 16_000_000) return cover;
  const image = await loadImage(bytes);
  const scale = Math.min(1, 300 / image.width, 400 / image.height);
  const canvas = createCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = await canvas.encode('webp', 76);
  const result = 'data:image/webp;base64,' + data.toString('base64');
  if (result.length >= cover.length || result.length > budget) return cover;
  while (size + result.length > budget) {
    const oldest = previews.keys().next().value!;
    size -= previews.get(oldest)!.length;
    previews.delete(oldest);
  }
  previews.set(key, result);
  size += result.length;
  return result;
}

export async function thumbnail(cover: string) {
  if (cover.length < 8192 || !/^data:image\/(jpeg|png|webp);base64,/i.test(cover)) return cover;
  const key = createHash('sha256').update(cover).digest('hex');
  const cached = previews.get(key);
  if (cached) return cached;
  // Bound concurrent decodes even when several lists are requested together.
  while (!pending.has(key) && pending.size >= 3) {
    await Promise.race(pending.values());
    if (previews.has(key)) return previews.get(key)!;
  }
  const active = pending.get(key);
  if (active) return active;
  const task = resize(cover, key).catch(() => cover).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
