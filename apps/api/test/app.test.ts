// Kiểm thử các API của ứng dụng Express.
import { gemini } from '../src/modules/ai/gemini.js';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { academicRegions } from '../../../packages/contracts/index.js';
import { createApp } from '../src/app.js';
import { assistantGuide, assistantSearch, assistantTermPattern } from '../src/modules/ai/assistant.js';
import { scanCover } from '../src/modules/ai/cover/scan.js';

const server = createApp().listen(0, '127.0.0.1');
let baseUrl: string;

before(async () => {
  if (!server.listening) await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test('health and the shared school catalog are available without MongoDB', async () => {
  const health = await fetch(baseUrl + '/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { api: 'ok', database: 'not_configured' });

  const catalog = await fetch(baseUrl + '/schools');
  assert.equal(catalog.status, 200);
  const rows = await catalog.json() as { region: string }[];
  assert.deepEqual(new Set(rows.map(school => school.region)), new Set(academicRegions.map(region => region.name)));
});

test('data endpoints return the existing unavailable response without MongoDB', async () => {
  for (const path of ['/me', '/documents', '/admin/overview']) {
    const response = await fetch(baseUrl + path);
    assert.equal(response.status, 503, path);
    assert.deepEqual(await response.json(), { error: 'MongoDB chưa kết nối.' });
  }
});

test('cover scanning sends a validated image to Gemini and keeps unreadable fields empty', async t => {
  const key = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
  });
  const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';
  const image = 'data:image/png;base64,' + data;
  const provider = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    const body = JSON.parse(String(init.body));
    assert.deepEqual(body.contents[0].parts[1].inlineData, { mimeType: 'image/png', data });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      title: 'Mạng máy tính', subject: 'Mạng máy tính', description: null,
    }) }] } }] });
  });
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(scanCover(image), /chưa được cấu hình Gemini/);
  process.env.GEMINI_API_KEY = 'test-provider-key';
  await assert.rejects(scanCover('data:image/png;base64,AAAA'), /Không đọc được tệp ảnh/);
  assert.equal(provider.mock.callCount(), 0);
  assert.deepEqual(await scanCover(image), { title: 'Mạng máy tính', subject: 'Mạng máy tính', description: '', category: undefined });
  assert.equal(provider.mock.callCount(), 1);
  provider.mock.mockImplementationOnce(async () => Response.json({ error: { status: 'RESOURCE_EXHAUSTED' } }, { status: 429 }));
  await assert.rejects(scanCover(image), /Gemini đã hết hạn mức/);
});

test('moderation retries a temporary Gemini error once, respecting quota and Retry-After', async t => {
  const original = { ...process.env };
  t.after(() => {
    for (const name of ['GEMINI_MODEL', 'GEMINI_API_KEY']) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  });
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.GEMINI_MODEL = 'models/gemini-2.5-flash';
  const responses = [
    new Response('', { status: 503 }),
    Response.json({ candidates: [{ content: { parts: [{ text: '{"complete":true}' }] } }] }),
    new Response('', { status: 502 }), new Response('', { status: 504 }),
    new Response('', { status: 429 }),
    new Response('', { status: 503, headers: { 'Retry-After': '60' } }),
  ];
  const provider = t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.match(url, /models\/gemini-2\.5-flash:generateContent$/);
    return responses.shift()!;
  });
  const scan = () => gemini('scan', {}, undefined, { retryTransient: true });
  assert.deepEqual(await scan(), { complete: true });
  assert.equal(provider.mock.callCount(), 2);
  await assert.rejects(scan(), /HTTP 504/);
  assert.equal(provider.mock.callCount(), 4);
  await assert.rejects(scan(), /hạn mức/);
  await assert.rejects(scan(), /HTTP 503/);
  assert.equal(provider.mock.callCount(), 6);
});

test('school endpoints return matching schools and their majors for every supported region', async () => {
  for (const region of academicRegions) {
    const response = await fetch(baseUrl + '/schools?region=' + region.id);
    assert.equal(response.status, 200);
    const rows = await response.json() as { id: string; region: string }[];
    assert.ok(rows.length, region.name);
    assert.ok(rows.every(school => school.region === region.name), region.name);
    const majors = await fetch(baseUrl + '/schools/' + rows[0].id + '/majors');
    assert.equal(majors.status, 200);
    assert.ok((await majors.json()).length, rows[0].id);
  }
  assert.equal((await fetch(baseUrl + '/schools?region=invalid')).status, 400);
  assert.equal((await fetch(baseUrl + '/schools/invalid/majors')).status, 404);
});


test('assistant guidance uses the current balance and explains free PDFs and QR exchanges', () => {
  assert.match(assistantGuide('Mình còn bao nhiêu EduPoints?', 120) ?? '', /120 EduPoints/);
  assert.match(assistantGuide('PDF có tốn điểm để tải về không?', 0) ?? '', /không cần EduPoints/);
  assert.match(assistantGuide('Dùng EduPoints đổi sách thế nào?', 120) ?? '', /tạm giữ.*quét QR/);
  assert.match(assistantGuide('Kiếm EduPoints bằng cách nào?', 120) ?? '', /Lượt tải xuống không cộng điểm/);
  assert.equal(assistantGuide('Tìm sách Quản trị dự án', 120), undefined);
});

test('assistant searches accented catalog terms and carries the subject into PDF follow-ups', () => {
  const question = 'Tìm sách Quản trị dự án';
  const search = assistantSearch('Còn PDF thì sao?', question);
  assert.equal(search.digital, true);
  assert.deepEqual(search.terms, ['quan', 'tri', 'du', 'an']);
  assert.ok(assistantTermPattern('quan').test('Quản trị dự án'));
  assert.ok(assistantTermPattern('du').test('Quản trị dự án'));
});
