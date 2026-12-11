import { randomBytes } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Request, Response } from 'express';

const require = createRequire(import.meta.url);
const pdfjs = dirname(require.resolve('pdfjs-dist/package.json'));
const scripts = new Map([
  ['jszip.js', require.resolve('jszip/dist/jszip.min.js')],
  ['docx-preview.js', join(dirname(require.resolve('docx-preview')), 'docx-preview.min.js')],
  ['pdf.min.mjs', join(pdfjs, 'legacy/build/pdf.min.mjs')],
  ['pdf.worker.min.mjs', join(pdfjs, 'legacy/build/pdf.worker.min.mjs')],
]);
const resources = new Map(['cmaps', 'standard_fonts'].map(directory => [
  directory, new Set(readdirSync(join(pdfjs, directory))),
]));

export function sendViewerAsset(req: Request, res: Response) {
  const { directory, name } = req.params;
  const path = directory
    ? resources.get(String(directory))?.has(String(name)) && join(pdfjs, String(directory), String(name))
    : scripts.get(String(name));
  if (!path) { res.sendStatus(404); return; }
  res.set('X-Content-Type-Options', 'nosniff').sendFile(path, { maxAge: '1d' });
}

const wordReader = `
async function renderDocument(bytes) {
  await window.docx.renderAsync(bytes, pages, null, {
    breakPages: true, ignoreLastRenderedPageBreak: false, renderAltChunks: false,
    renderComments: false, useBase64URL: true,
  });
  pages.querySelectorAll('a').forEach(link => link.removeAttribute('href'));
  const sheets = Array.from(pages.querySelectorAll('section.docx'));
  const widest = Math.max(...sheets.map(sheet => sheet.offsetWidth), 1);
  const fit = () => { pages.style.zoom = Math.min(1, Math.max(1, document.documentElement.clientWidth - 16) / widest); };
  fit();
  window.addEventListener('resize', fit);
}
`;

const pdfReader = `
async function renderDocument(bytes) {
  const assets = new URL('../viewer-assets/', location.href);
  const { getDocument, GlobalWorkerOptions } = await import(new URL('pdf.min.mjs', assets).href);
  GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', assets).href;
  const pdf = await getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false, useWasm: false, useSystemFonts: true,
    standardFontDataUrl: new URL('standard_fonts/', assets).href,
    cMapUrl: new URL('cmaps/', assets).href, cMapPacked: true,
  }).promise;
  const first = await pdf.getPage(1);
  const viewport = first.getViewport({ scale: 1 });
  const sections = [];
  const nearbySections = new Set();
  const pending = new Set();
  let rendering = false;

  for (let number = 1; number <= pdf.numPages; number++) {
    const section = document.createElement('section');
    section.className = 'pdf-sheet';
    section.style.aspectRatio = viewport.width + '/' + viewport.height;
    section.setAttribute('aria-label', 'Trang ' + number + ' / ' + pdf.numPages);
    const label = document.createElement('span');
    label.className = 'page-number';
    label.textContent = number + ' / ' + pdf.numPages;
    section.append(label);
    pages.append(section);
    sections.push(section);
  }

  async function renderNearbyPages() {
    if (rendering) return;
    rendering = true;
    try {
      for (const section of pending) {
        pending.delete(section);
        if (section.querySelector('canvas')) continue;
        const number = sections.indexOf(section) + 1;
        let page;
        const canvas = document.createElement('canvas');
        try {
          page = await pdf.getPage(number);
          const size = page.getViewport({ scale: 1 });
          const scale = Math.min(section.clientWidth * Math.min(devicePixelRatio || 1, 2) / size.width,
            Math.sqrt(3_000_000 / (size.width * size.height)));
          const display = page.getViewport({ scale });
          section.style.aspectRatio = size.width + '/' + size.height;
          canvas.width = Math.max(1, Math.ceil(display.width));
          canvas.height = Math.max(1, Math.ceil(display.height));
          await page.render({ canvas, viewport: display }).promise;
          if (nearbySections.has(section)) section.prepend(canvas);
        } catch {
          section.firstElementChild.textContent = 'Không đọc được trang ' + number;
        } finally {
          if (!canvas.isConnected) canvas.width = canvas.height = 0;
          page?.cleanup();
        }
      }
    } finally {
      rendering = false;
    }
  }
  const nearby = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const section = entry.target;
      if (entry.isIntersecting) {
        nearbySections.add(section);
        pending.add(section);
      } else {
        nearbySections.delete(section);
        pending.delete(section);
        const canvas = section.querySelector('canvas');
        if (canvas) {
          canvas.width = canvas.height = 0;
          canvas.remove();
        }
      }
    }
    void renderNearbyPages();
  }, { rootMargin: '600px 0px' });
  sections.forEach(section => nearby.observe(section));
  const start = Math.min(pdf.numPages, startPage);
  if (start > 1) requestAnimationFrame(() => sections[start - 1].scrollIntoView());
}
`;

export function sendDocumentView(res: Response, id: string, format: 'pdf' | 'docx', startPage: number) {
  const nonce = randomBytes(16).toString('base64');
  const word = format === 'docx';
  res.set({
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}' 'strict-dynamic'; worker-src 'self' blob:; style-src 'unsafe-inline'; connect-src 'self'; img-src data: blob:; font-src 'self' data: blob:; base-uri 'none'; form-action 'none'`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.type('html').send(`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Đọc toàn văn tài liệu</title>
<style>
html { background:#edf2f0; color:#123128; }
body { margin:0; }
#status { margin:24px; text-align:center; font: 15px system-ui; }
#status[hidden] { display:none; }
button { margin-top:10px; border:1px solid #a6c9bb; border-radius:8px; padding:8px 14px; background:#fff; color:#135b48; cursor:pointer; }
.docx-wrapper { padding:10px 0 !important; background:transparent !important; }
.docx-wrapper .docx { box-shadow:0 1px 5px #193d321f !important; margin:0 auto 14px !important; }
.pdf-sheet { position:relative; width:calc(100% - 20px); max-width:960px; margin:10px auto 14px; box-shadow:0 1px 5px #193d3230; background:#fff; }
.pdf-sheet canvas { display:block; width:100%; height:100%; }
.page-number { position:absolute; bottom:8px; right:8px; border-radius:5px; background:#fffffff0; padding:4px 6px; font:11px system-ui; }
</style>
${word ? `<script nonce="${nonce}" src="../viewer-assets/jszip.js"></script>
<script nonce="${nonce}" src="../viewer-assets/docx-preview.js"></script>` : ''}
</head>
<body>
<div id="status" role="status">
  <div id="message">Đang mở tài liệu…</div>
  <button id="retry" type="button" hidden>Tải lại tài liệu</button>
</div>
<main id="pages" aria-label="Các trang tài liệu"></main>
<script nonce="${nonce}">
const pages = document.getElementById('pages');
const startPage = ${startPage};
${word ? wordReader : pdfReader}
const status = document.getElementById('status');
const message = document.getElementById('message');
const retry = document.getElementById('retry');
retry.addEventListener('click', openDocument);
async function openDocument() {
  retry.hidden = true;
  message.textContent = 'Đang mở tài liệu…';
  try {
    const response = await fetch('../../documents/${id}/file');
    if (!response.ok) throw new Error('Tệp chưa đọc được');
    await renderDocument(await response.arrayBuffer());
    status.hidden = true;
  } catch {
    pages.replaceChildren();
    message.textContent = 'Chưa mở được tài liệu. Bạn có thể thử lại hoặc tải tệp gốc.';
    retry.hidden = false;
  }
}
void openDocument();
</script>
</body>
</html>`);
}
