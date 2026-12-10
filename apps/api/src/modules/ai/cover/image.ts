import { createCanvas, loadImage } from '@napi-rs/canvas';

export async function prepareCoverImages(bytes: Buffer) {
  const image = await loadImage(bytes);
  const scale = Math.min(5, 1350 / Math.max(image.width, image.height));
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height);
  const rowLightCounts = new Uint32Array(height);
  const histogram = new Uint32Array(256);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const gray = Math.round(0.25 * pixels.data[i] + 0.65 * pixels.data[i + 1] + 0.10 * pixels.data[i + 2]);
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = gray;
    histogram[gray]++;
    const point = i / 4;
    const x = point % width;
    if (gray >= 155 && x >= width * 0.16 && x < width * 0.84) rowLightCounts[Math.floor(point / width)]++;
  }
  function percentile(fraction: number) {
    let total = 0;
    for (let i = 0; i < histogram.length; i++) {
      total += histogram[i];
      if (total >= width * height * fraction) return i;
    }
    return 255;
  }
  const dark = percentile(0.06);
  const light = percentile(0.94);
  if (light - dark >= 30) {
    for (let i = 0; i < pixels.data.length; i += 4) {
      const adjusted = (pixels.data[i] - dark) * 255 / (light - dark);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = adjusted;
    }
  }
  ctx.putImageData(pixels, 0, 0);

  let start = -1;
  let band: { top: number; bottom: number } | undefined;
  for (let y = 0; y <= height; y++) {
    if (rowLightCounts[y] >= width * 0.43) {
      if (start < 0) start = y;
    } else if (start >= 0) {
      const length = y - start;
      if (start >= height * 0.07 && y <= height * 0.82 && length >= height * 0.07 && length <= height * 0.43 &&
        (!band || length > band.bottom - band.top)) band = { top: start, bottom: y };
      start = -1;
    }
  }
  const top = band ? Math.max(0, band.top - Math.round(height * 0.024)) : 0;
  const bottom = band ? Math.min(height, band.bottom + Math.round(height * 0.024)) : Math.round(height * 0.68);
  const crop = createCanvas(width, bottom - top);
  crop.getContext('2d').drawImage(canvas, 0, top, width, bottom - top, 0, 0, width, bottom - top);
  return { full: canvas.toBuffer('image/png'), focus: crop.toBuffer('image/png') };
}
