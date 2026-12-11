import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Request, Response } from 'express';

const require = createRequire(import.meta.url);
const scripts = new Map([
  ['jszip.js', require.resolve('jszip/dist/jszip.min.js')],
  ['docx-preview.js', join(dirname(require.resolve('docx-preview')), 'docx-preview.min.js')],
]);

export function sendWordViewScript(req: Request, res: Response) {
  const script = scripts.get(String(req.params.script));
  if (!script) { res.sendStatus(404); return; }
  res.set('X-Content-Type-Options', 'nosniff').sendFile(script, { maxAge: '1d' });
}

export function sendWordView(res: Response, id: string) {
  const nonce = randomBytes(16).toString('base64');
  res.set({
    'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; connect-src 'self'; img-src data: blob:; font-src data: blob:; base-uri 'none'; form-action 'none'`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.type('html').send(`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Xem tài liệu Word</title>
<style>
html { background:#edf2f0; color:#123128; }
body { margin:0; }
#status { margin:24px; text-align:center; font: 15px system-ui; }
#status:empty { display:none; }
.docx-wrapper { padding:10px 0 !important; background:transparent !important; }
.docx-wrapper .docx { box-shadow:0 1px 5px #193d321f !important; margin:0 auto 14px !important; }
</style>
<script nonce="${nonce}" src="../word-view-assets/jszip.js"></script>
<script nonce="${nonce}" src="../word-view-assets/docx-preview.js"></script>
</head>
<body>
<p id="status" role="status">Đang mở tài liệu…</p>
<main id="pages" aria-label="Các trang tài liệu"></main>
<script nonce="${nonce}">
(async () => {
  const status = document.getElementById('status');
  const pages = document.getElementById('pages');
  try {
    const response = await fetch('../../documents/${id}/file');
    if (!response.ok) throw new Error('Tệp chưa đọc được');
    await window.docx.renderAsync(await response.arrayBuffer(), pages, null, {
      breakPages: true, ignoreLastRenderedPageBreak: false, renderAltChunks: false,
      renderComments: false, useBase64URL: true,
    });
    pages.querySelectorAll('a').forEach(link => link.removeAttribute('href'));
    const sheets = Array.from(pages.querySelectorAll('section.docx'));
    const widest = Math.max(...sheets.map(sheet => sheet.offsetWidth), 1);
    const fit = () => { pages.style.zoom = Math.min(1, (document.documentElement.clientWidth - 16) / widest); };
    fit();
    window.addEventListener('resize', fit);
    status.textContent = '';
  } catch {
    pages.replaceChildren();
    status.setAttribute('role', 'alert');
    status.textContent = 'Chưa mở được bố cục Word. Hãy thử xem văn bản hoặc tải tệp gốc.';
  }
})();
</script>
</body>
</html>`);
}
