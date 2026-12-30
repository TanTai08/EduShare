// Kiểm thử thao tác với tài liệu và tệp đính kèm.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { pdfApprovalPoints, pdfUploadMaxBytes } from '../../../packages/contracts/index.js';
import { readingFileName } from '../src/modules/documents/reading-pdf.js';
import { pdfPageFingerprint } from '../src/modules/documents/approval-reward.js';
import { destroyManagedWordAsset, documentBytes, pdfBytes, storeMedia } from '../src/modules/media/storage.js';
import { listing } from '../src/modules/documents/validation.js';
import { buildPdfCover } from '../src/modules/documents/pdf-cover.js';

const textbook = {
  title: 'Giáo trình', subject: 'Lập trình WEB', category: 'Công nghệ thông tin',
  description: 'Giáo trình bản in có ghi chú.', type: 'sale', price: 25_000,
};

test('the PDF cover uses page one even when it contains no searchable text', async () => {
  const drawing = '0 0.5 0 rg 0 0 600 340 re f\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 340] /Resources << >> /Contents 4 0 R >>',
    '<< /Length ' + drawing.length + ' >>\nstream\n' + drawing + 'endstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
    return String(offset).padStart(10, '0') + ' 00000 n \n';
  });
  const xref = pdf.length;
  pdf += 'xref\n0 5\n0000000000 65535 f \n' + offsets.join('') +
    'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';

  const cover = await buildPdfCover(Buffer.from(pdf));
  assert.equal(cover?.pdfPageCount, 1);
  assert.ok(cover?.hasPdfThumbnail && cover.pdfThumbnail?.length);
  assert.equal(cover.pdfThumbnail.subarray(1, 4).toString(), 'PNG');
});

test('description is optional while title, subject and description limits remain enforced', () => {
  for (const description of [undefined, '', '   ']) {
    assert.equal(listing.parse({ ...textbook, description }).description, '');
  }
  assert.equal(listing.safeParse({ ...textbook, description: 'x'.repeat(1201) }).success, false);
  for (const key of ['title', 'subject']) assert.equal(listing.safeParse({ ...textbook, [key]: ' ' }).success, false);
});

test('free documents accept an uploaded PDF or an HTTPS link', () => {
  const digital = { ...textbook, type: 'digital', price: 0 };
  const pdf = Buffer.from('%PDF-1.4\n').toString('base64');
  assert.equal(listing.parse({ ...digital, pdf }).pdf, pdf);
  assert.equal(listing.parse({ ...digital, fileUrl: ' https://example.com/notes.pdf ' }).fileUrl, 'https://example.com/notes.pdf');
  assert.equal(listing.safeParse(digital).success, false);
  assert.equal(listing.safeParse({ ...digital, fileUrl: 'http://example.com/notes.pdf' }).success, false);
  assert.equal(listing.safeParse({ ...textbook, pdf }).success, false);
});

test('PDF category is automatic and old print categories map to the two print choices', () => {
  assert.equal(listing.parse({ ...textbook, category: 'Giáo trình' }).category, 'Sách & giáo trình');
  assert.equal(listing.parse({ ...textbook, type: 'points', price: 10, category: 'Slide bản in' }).category, 'Tài liệu photo');
  assert.equal(listing.parse({ ...textbook, type: 'digital', price: 0, fileUrl: 'https://example.com/notes.pdf' }).category, 'File PDF');
});

test('only the three active modes can be published', () => {
  const photo = { ...textbook, category: 'Tài liệu photo' };
  for (const price of [8_000, 17_300]) {
    assert.equal(listing.parse({ ...photo, price }).price, price);
  }
  assert.equal(listing.safeParse({ ...photo, type: 'gift', price: 0 }).success, false);
  assert.equal(listing.safeParse({ ...textbook, category: 'Giáo trình', type: 'barter', price: 0 }).success, false);
  assert.equal(listing.safeParse({ ...photo, type: 'points', price: 10 }).success, true);
  assert.equal(listing.safeParse({ ...textbook, category: 'File PDF' }).success, false);
  assert.equal(listing.safeParse({ ...photo, type: 'digital', fileUrl: 'https://example.com/notes.pdf', price: 10 }).success, false);
});

test('point prices respect the range for each physical category', () => {
  for (const [category, min, max] of [['Tài liệu photo', 5, 15], ['Sách & giáo trình', 15, 35]] as const) {
    const exchange = { ...textbook, category, type: 'points' };
    for (const price of [min, max]) assert.equal(listing.safeParse({ ...exchange, price }).success, true);
    for (const price of [min - 1, max + 1]) assert.equal(listing.safeParse({ ...exchange, price }).success, false);
  }
});

test('PDF rewards increase at 5 and 15 eligible pages', () => {
  assert.deepEqual([0, 1, 4, 5, 14, 15, 150].map(pdfApprovalPoints), [0, 2, 2, 3, 3, 5, 5]);
  const body = 'Nội dung hướng dẫn giải bài tập thực hành và cách kiểm tra kết quả';
  assert.equal(pdfPageFingerprint('Bìa Tài liệu 1'), undefined);
  assert.equal(pdfPageFingerprint(body + '\n12'), pdfPageFingerprint(body.toUpperCase() + '\n31'));
});


test('the shared file upload checks the attachment against its extension', () => {
  const digital = { ...textbook, type: 'digital', price: 0 };
  const pdf = Buffer.from('%PDF-1.4\n').toString('base64');
  assert.equal(listing.safeParse({ ...digital, fileName: 'tai-lieu.PDF', file: pdf }).success, true);
  assert.equal(listing.safeParse({ ...digital, fileName: 'tai-lieu.doc', file: pdf }).success, false);
  assert.equal(listing.safeParse({ ...digital, fileName: 'tai-lieu.docx', file: pdf }).success, false);
  assert.equal(listing.safeParse({ ...digital, fileName: 'tai-lieu.pdf', file: pdf, pdf }).success, false);
});

test('PDF publishing accepts a version header after leading bytes and rejects renamed non-PDF files', () => {
  const digital = { ...textbook, type: 'digital', price: 0 };
  const payload = (bytes: Buffer) => ({ ...digital, pdf: bytes.toString('base64') });
  const prefixedPdf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('\r\n%PDF-2.0\n')]);
  assert.equal(listing.safeParse(payload(prefixedPdf)).success, true);
  assert.equal(listing.safeParse(payload(Buffer.from('PK\u0003\u0004not a PDF'))).success, false);
  assert.equal(listing.safeParse(payload(Buffer.concat([Buffer.alloc(1024), prefixedPdf]))).success, false);
});

test('PDF publishing checks the decoded 10 MB limit, including the base64 padding boundary', () => {
  const digital = { ...textbook, type: 'digital', price: 0 };
  const pdf = Buffer.alloc(pdfUploadMaxBytes + 1);
  pdf.write('%PDF-1.4\n');
  assert.equal(listing.safeParse({ ...digital, pdf: pdf.subarray(0, -1).toString('base64') }).success, true);
  const oversized = listing.safeParse({ ...digital, pdf: pdf.toString('base64') });
  assert.equal(oversized.success, false);
  if (!oversized.success) assert.equal(oversized.error.issues[0]?.message, 'Tệp vượt quá 10 MB.');
});

test('Cloudinary stores private PDFs without a delivery URL and reads them with a short-lived signature', async (t) => {
  const settings = { CLOUDINARY_CLOUD_NAME: 'test-cloud', CLOUDINARY_API_KEY: 'test-key', CLOUDINARY_API_SECRET: 'test-secret' };
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const pdf = Buffer.alloc(8_000_000);
  pdf.write('%PDF-1.4\n');
  let publicId: string;
  const verifySignature = (data: FormData | URLSearchParams, keys: string[]) => {
    const payload = keys.map(key => `${key}=${data.get(key)}`).join('&');
    assert.equal(data.get('signature'), createHash('sha256').update(payload + settings.CLOUDINARY_API_SECRET).digest('hex'));
  };
  const cloudinary = t.mock.method(globalThis, 'fetch', async (address: string, options?: RequestInit) => {
    const url = new URL(address);
    assert.equal(url.origin, 'https://api.cloudinary.com');
    if (url.pathname.endsWith('/upload')) {
      const form = options?.body as FormData;
      assert.equal(form.get('type'), 'private');
      verifySignature(form, ['public_id', 'timestamp', 'type']);
      assert.deepEqual(Buffer.from(await (form.get('file') as File).arrayBuffer()), pdf);
      publicId = String(form.get('public_id'));
      return Response.json({ public_id: publicId, resource_type: 'raw', type: 'private' });
    }
    assert.equal(url.pathname, '/v1_1/test-cloud/raw/download');
    assert.equal(url.searchParams.get('public_id'), publicId);
    assert.equal(url.searchParams.get('type'), 'private');
    assert.equal(Number(url.searchParams.get('expires_at')) - Number(url.searchParams.get('timestamp')), 120);
    verifySignature(url.searchParams, ['expires_at', 'public_id', 'timestamp', 'type']);
    return new Response(new Uint8Array(pdf));
  });
  const storedPdfUrl = await storeMedia(pdf, 'raw');
  assert.equal(storedPdfUrl, `https://res.cloudinary.com/test-cloud/raw/private/${publicId!}`);
  assert.deepEqual(await pdfBytes({ storedPdfUrl }), pdf);
  assert.equal(cloudinary.mock.calls.length, 2);
});

test('a Cloudinary document rejection allows MongoDB fallback and logs only sanitized diagnostics', async (t) => {
  const settings = { CLOUDINARY_CLOUD_NAME: 'test-cloud', CLOUDINARY_API_KEY: 'test-key', CLOUDINARY_API_SECRET: 'test-secret' };
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const warn = t.mock.method(console, 'warn', () => {});
  const cloudinary = t.mock.method(globalThis, 'fetch', async (_url: string, _options: RequestInit) =>
    Response.json({ error: { message: 'Unsupported format with sensitive diagnostic text' } }, { status: 400 }));
  const bytes = Buffer.from('document bytes');
  assert.equal(await storeMedia(bytes, 'raw', 'doc'), undefined);
  assert.equal(await storeMedia(bytes, 'raw', 'docx'), undefined);
  assert.equal(await storeMedia(bytes, 'raw', 'pdf'), undefined);
  await assert.rejects(storeMedia('data:image/png;base64,AAAA', 'image'), { status: 502 });
  assert.deepEqual(warn.mock.calls[0]?.arguments, ['Cloudinary upload failed',
    { kind: 'raw', format: 'doc', category: 'format', status: 400, fallback: 'MongoDB' }]);
  cloudinary.mock.mockImplementationOnce(async (_url: string, options: RequestInit) => {
    const signature = (options.body as FormData).get('signature');
    return Response.json({ error: { message: `Private upload blocked for test-key test-secret ${signature}. See https://example.test/token` } }, { status: 403 });
  });
  assert.equal(await storeMedia(bytes, 'raw', 'docx'), undefined);
  assert.deepEqual(warn.mock.calls.at(-1)?.arguments, ['Cloudinary upload failed', {
    kind: 'raw', format: 'docx', category: 'permissions', status: 403,
    reason: 'Private upload blocked for [ẩn] [ẩn] [ẩn]. See [url]', fallback: 'MongoDB',
  }]);
  cloudinary.mock.mockImplementationOnce(async (_url: string, options: RequestInit) =>
    Response.json({ public_id: (options.body as FormData).get('public_id'), resource_type: 'raw', type: 'upload' }));
  assert.equal(await storeMedia(bytes, 'raw', 'docx'), undefined);
  assert.deepEqual(warn.mock.calls.at(-1)?.arguments, ['Cloudinary upload failed', {
    kind: 'raw', format: 'docx', category: 'invalid-response', status: 200,
    reason: 'private-asset-metadata', fallback: 'MongoDB',
  }]);
  assert.doesNotMatch(JSON.stringify(warn.mock.calls.map(call => call.arguments)), /sensitive|test-secret|test-key/);
});

test('legacy Word downloads use a PDF filename', () => {
  assert.equal(readingFileName({ fileFormat: 'doc', fileName: 'Báo cáo.DOC' }), 'Báo cáo.pdf');
  assert.equal(readingFileName({ fileFormat: 'docx', fileName: 'Báo cáo.docx' }), 'Báo cáo.pdf');
  assert.equal(readingFileName({ fileFormat: 'pdf', fileName: 'Báo cáo.PDF' }), 'Báo cáo.PDF');
  assert.equal(readingFileName({ fileFormat: 'docx' }), 'tai-lieu.pdf');
});

test('private document downloads accept Cloudinary redirects and retry via signed CDN', async (t) => {
  const settings = { CLOUDINARY_CLOUD_NAME: 'test-cloud', CLOUDINARY_API_KEY: 'test-key', CLOUDINARY_API_SECRET: 'test-secret' };
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const publicId = 'edushare/4fcc2e72-9650-474a-bb0c-a868d71dce2f.docx';
  const storedPdfUrl = 'https://res.cloudinary.com/test-cloud/raw/private/' + publicId;
  const redirect = 'https://res.cloudinary.com/test-cloud/raw/private/v2/' + publicId;
  const data = Buffer.from('sample');
  let tries = 0;
  t.mock.method(globalThis, 'fetch', async (address: string | URL) => {
    const url = new URL(address);
    tries++;
    if (tries === 1) return new Response(null, { status: 302, headers: { location: redirect } });
    if (tries === 2) { assert.equal(url.href, redirect); return new Response(null, { status: 403 }); }
    const hash = createHash('sha256').update(publicId + settings.CLOUDINARY_API_SECRET).digest('base64url').slice(0, 32);
    assert.equal(url.href, `https://res.cloudinary.com/test-cloud/raw/private/s--${hash}--/v1/${publicId}`);
    return new Response(new Uint8Array(data));
  });
  assert.deepEqual(await documentBytes({ storedPdfUrl, fileFormat: 'docx' }), data);
  assert.equal(tries, 3);
});


test('Cloudinary cleanup signs only EduShare Word asset deletions and accepts retries', async (t) => {
  const settings = { CLOUDINARY_CLOUD_NAME: 'test-cloud', CLOUDINARY_API_KEY: 'test-key', CLOUDINARY_API_SECRET: 'test-secret' };
  const previous = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const assetId = 'edushare/4fcc2e72-9650-474a-bb0c-a868d71dce2f';
  const prefix = 'https://res.cloudinary.com/test-cloud/raw/private/v1/';
  const cloudinary = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'https://api.cloudinary.com/v1_1/test-cloud/raw/destroy');
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'POST');
    const parameters = options.body as URLSearchParams;
    assert.equal(parameters.get('public_id'), assetId + '.docx');
    const signed = ['invalidate', 'public_id', 'timestamp', 'type'].map(key => key + '=' + parameters.get(key)).join('&');
    assert.equal(parameters.get('signature'), createHash('sha256').update(signed + 'test-secret').digest('hex'));
    return Response.json({ result: 'not found' });
  });
  assert.equal(await destroyManagedWordAsset(prefix + assetId + '.pdf'), false);
  assert.equal(await destroyManagedWordAsset(prefix.replace('test-cloud', 'another-cloud') + assetId + '.docx'), false);
  assert.equal(await destroyManagedWordAsset(prefix + 'another-folder/report.docx'), false);
  assert.equal(await destroyManagedWordAsset(prefix + assetId + '.docx'), true);
  assert.equal(cloudinary.mock.calls.length, 1);
});

import { analyzePages, similarities, frequencies, evaluate } from '../src/modules/moderation/scoring.js';
test('moderation distinguishes repeated pages, sparse pages, similar text and physical weights', () => {
  const page='Trường đại học công nghệ thông tin và truyền thông Việt Hàn Đà Nẵng';
  const data=analyzePages([page,'',page]);
  assert.deepEqual(data.sparse,[2]);
  assert.deepEqual(data.repeated,[3]);
  assert.equal(data.valid,1);
  assert.deepEqual(similarities(frequencies(page),[frequencies(page),frequencies('robotics')]),[100,0]);
  const risk={content:0,duplicate:0,fraud:100,quality:0,history:0,mismatch:0};
  assert.equal(evaluate(risk,true),20);
  assert.equal(evaluate(risk,false),0);
});

import { initial, settingsSchema } from '../src/modules/moderation/queue.js';
test('moderation starts in manual and validates bounds and totals',()=>{
  assert.equal(settingsSchema.parse(initial).mode,'manual');
  assert.equal(settingsSchema.safeParse({...initial,high:90}).success,false);
  assert.equal(settingsSchema.safeParse({...initial,weights:{...initial.weights,fraud:0}}).success,false);
});

import { riskTier } from '../src/modules/moderation/scoring.js';
test('automatic review uses inclusive bands and holds warnings for admin',()=>{
  assert.deepEqual([0,19,20,49,50,79,80,100].map(score=>riskTier(score,false)),[0,0,1,1,2,2,3,3]);
  assert.equal(riskTier(0,true),1);
  assert.equal(riskTier(19,true),1);
  assert.equal(riskTier(NaN,false),1);
});

test('cover previews are bounded and preserve remote, small and malformed covers', async () => {
  const { thumbnail } = await import('../src/modules/documents/thumbnail.js');
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  const canvas = createCanvas(600, 800);
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = i % 2 ? '#383838' : '#dddddd';
    ctx.fillRect(0, i, 600, 1);
  }
  const original = canvas.toDataURL('image/jpeg');
  const [a,b] = await Promise.all([thumbnail(original), thumbnail(original)]);
  assert.equal(a, b);
  assert.ok(a.length < original.length);
  const image = await loadImage(Buffer.from(a.split(',')[1], 'base64'));
  assert.deepEqual([image.width, image.height], [300, 400]);
  for (const value of ['https://example.org/cover.jpg', 'data:image/png;base64,AA==', 'data:image/jpeg;base64,' + 'A'.repeat(9000)]) {
    assert.equal(await thumbnail(value), value);
  }
});
