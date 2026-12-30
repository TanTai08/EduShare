// So sánh ảnh bìa bằng lưới 24 × 24 để nhận biết ảnh gần giống.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { imageSize } from 'image-size';

// A small luminance grid is a review signal only. Never reject on visual similarity.
const side = 24;
export async function coverGrid(bytes: Buffer) {
  let size;
  try { size = imageSize(bytes); } catch { return ''; }
  if (!['png','jpg','webp'].includes(size.type || '') || size.width * size.height > 16_000_000) return '';
  const image = await loadImage(bytes);
  const context = createCanvas(side, side).getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 0, side, side);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, side, side);
  const pixels = context.getImageData(0, 0, side, side).data;
  const grid = Buffer.alloc(side * side);
  for (let i = 0; i < grid.length; i++) {
    const j = i * 4;
    grid[i] = Math.round(0.299 * pixels[j] + 0.587 * pixels[j + 1] + 0.114 * pixels[j + 2]);
  }
  return grid.toString('base64');
}

export function similarCover(a: string, b: string) {
  if (!a || !b) return false;
  const left = Buffer.from(a, 'base64'), right = Buffer.from(b, 'base64');
  if (left.length !== side * side || left.length !== right.length) return false;
  let error = 0, contrast = 0;
  for (let i = 0; i < left.length; i++) {
    error += Math.abs(left[i] - right[i]);
    if (i % side && Math.abs(left[i] - left[i - 1]) >= 16 && Math.abs(right[i] - right[i - 1]) >= 16) contrast++;
  }
  // Exclude blank or nearly uniform images. Thresholds are heuristic, not probabilities.
  return contrast >= 24 && error <= left.length * 6;
}
