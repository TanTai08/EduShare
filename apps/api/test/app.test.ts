import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { academicRegions } from '../../../packages/contracts/index.js';
import { createApp } from '../src/app.js';
import { assistantGuide, assistantSearch, assistantTermPattern } from '../src/modules/ai/assistant.js';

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
