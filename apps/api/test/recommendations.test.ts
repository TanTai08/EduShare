import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { models } from '../src/models.js';
import { createSession } from '../src/modules/auth/session.js';
import { rank, type Signal } from '../src/modules/recommendations/rank.js';

const docs = [
  { id: 'one', title: 'Ngôn ngữ Python', subject: 'Lập trình' },
  { id: 'two', title: 'Python cơ bản', subject: 'Lap trinh' },
  { id: 'three', title: 'Quản trị', subject: 'Marketing', school: 'VKU', major: 'Kinh tế', downloads: 15 },
];
const candidates = new Set(['two', 'three']);
const now = Date.now();
const profile = { school: 'VKU', major: 'Kinh tế' };
const saved: Signal = { id: 'one', kind: 'save', at: now };

test('cold start, accent folding, time decay, hide, duplicate signals and logistic inference', () => {
  const cold = rank(docs, candidates, [], profile);
  assert.equal(cold[0].id, 'three');
  assert.equal(cold[0].score, .35);
  const hot = rank(docs, candidates, [saved], profile, undefined, now);
  assert.equal(hot[0].id, 'two');
  assert.ok(hot[0].x[0] > 0 && hot[0].x[1] > 0);
  assert.deepEqual(hot, rank(docs, candidates, [saved, saved], profile, undefined, now));
  assert.equal(rank(docs, candidates, [saved], profile, undefined, now + 90 * 86400000)[0].id, 'three');
  assert.equal(rank(docs, candidates, [saved, { id: 'two', kind: 'hide', at: now }], profile).length, 1);
  const learned = rank(docs, candidates, [saved], profile, { coefficients: [0, 0, 0, 0, 1], intercept: -1 });
  assert.equal(learned[0].id, 'three');
  assert.equal(learned[0].score, .5);
});

const port = process.env.EDUSHARE_TEST_MONGO_PORT;
test('recommendations API isolates students, filters availability and records scoped clicks', { skip: !port }, async t => {
  assert.match(port!, /^\d{1,5}$/);
  const db = 'test_rec_' + randomUUID().replaceAll('-', '');
  await connectDatabase('mongodb://127.0.0.1:' + port + '/' + db);
  const server = createApp().listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/recommendations';
  const member = (email: string, region = 'Đà Nẵng') => models.users.create({ email, region, name: email });
  const [me, local, other] = await Promise.all([member('me'), member('local'), member('other', 'Hà Nội')]);
  const book = (owner: string, title: string, status = 'approved') =>
    models.docs.create({ owner, title, subject: title, status, type: 'sale', price: 10 });
  const python = await book(local.id, 'Python');
  await book(other.id, 'Python ở xa');
  const math = await models.docs.create({ owner: other.id, title: 'Toán', subject: 'Toán', status: 'approved', type: 'digital' });
  const savedBook = await book(local.id, 'Python');
  await models.users.updateOne({ _id: me.id }, { saved: [savedBook.id] });
  await book(me.id, 'own');
  await book(local.id, 'hidden', 'pending');
  const held = await book(local.id, 'held');
  await models.deals.create({ doc: held.id, status: 'requested' });
  const token = (await createSession(me)).token;
  const second = (await createSession(other)).token;
  const call = (key: string, query = '', data?: unknown) => fetch(url + query, {
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    method: data ? 'POST' : 'GET', body: JSON.stringify(data),
  });
  assert.equal((await fetch(url)).status, 401);
  const { items, batch } = await (await call(token)).json();
  assert.deepEqual(items.map((d: { id: string }) => d.id), [python.id, math.id]);
  assert.equal((await (await call(token, '?region=' + encodeURIComponent('Đà Nẵng'))).json()).items.length, 1);
  const event = { kind: 'view', batch, doc: python.id };
  await call(second, '/events', event);
  assert.equal((await models.suggestions.findById(batch))!.clicked.length, 0);
  assert.equal((await call(token, '/events', event)).status, 204);
  assert.deepEqual([...(await models.suggestions.findById(batch))!.clicked], [python.id]);
  await models.interests.deleteMany({ user: me.id, kind: 'view' });
  await call(token, '/events', { ...event, kind: 'hide' });
  assert.equal((await (await call(token)).json()).items[0].id, math.id);
  assert.equal((await call(token, '/events', { ...event, kind: 'deal' })).status, 400);
  await call(token, '/events', { doc: math.id, kind: 'read' });
  assert.deepEqual((await (await call(token)).json()).items, []);
});
