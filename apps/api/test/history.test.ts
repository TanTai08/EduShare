// Kiểm thử phân trang lịch sử theo bản ghi trước.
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
const port = process.env.EDUSHARE_TEST_MONGO_PORT;
test('history cursors isolate accounts and paginate ties, document pages and wallet filters', { skip: !port }, async t => {
  assert.match(port!, /^\d{1,5}$/);
  const db = 'test_history_' + randomUUID().replaceAll('-', '');
  await connectDatabase('mongodb://127.0.0.1:' + port + '/' + db);
  const server = createApp().listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const [me, peer, other] = await Promise.all(['me','peer','other'].map(email =>
    models.users.create({ email, name: email, region: 'Đà Nẵng' })));
  const { token } = await createSession(me);
  const get = (path: string) => fetch(url + path, { headers: { Authorization: 'Bearer ' + token } });
  const post = await models.communityPosts.create({ author: peer.id, scope: 'national', topic: 'books', body: 'Java [1]', anonymous: true });
  const remote = await models.communityPosts.create({ author: peer.id, scope: 'local', region: 'Hà Nội', body: 'Java' });
  const save = (id: string, saved: boolean) => fetch(url + '/community/' + id + '/save', {
    method: 'POST', headers: {Authorization:'Bearer ' + token, 'Content-Type':'application/json'}, body:JSON.stringify({saved}),
  });
  assert.equal((await save(remote.id, true)).status,404);
  assert.equal((await save(post.id, true)).status,200);
  const saved = await (await get('/community?scope=national&view=saved&q=%5B1%5D')).json();
  assert.equal(saved.length, 1);
  assert.equal(saved[0].author, null);
  assert.equal(saved[0].saved, true);
  assert.equal((await save(post.id, false)).status,200);
  assert.deepEqual(await (await get('/community?scope=national&view=saved')).json(), []);
  const createdAt = new Date();
  const rows = Array.from({length: 102}, (_, i) => i);
  await models.points.insertMany(rows.map(i => ({ user: me.id, key: String(i), amount: i % 2 ? 1 : -1, createdAt })));
  await models.messages.insertMany(rows.map(i => ({ from: me.id, to: peer.id, text: String(i), createdAt })));
  const foreign = await models.points.create({ user: other.id, key: 'other', amount: 3 });
  const hidden = await models.messages.create({from: other.id, to: me.id, text:'private'});
  const chat = '/chat/' + peer.id;
  for (const path of ['/points', chat]) {
    const page = async (suffix: string) => {
      const response = await get(path + suffix);
      assert.equal(response.status, 200);
      const data = await response.json();
      return (Array.isArray(data) ? data : data.entries) as {_id:string}[];
    };
    const first = await page('');
    assert.equal(first.length, 100);
    const second = await page('?before=' + first[path === chat ? 0 : 99]._id);
    assert.equal(second.length, 2);
    assert.equal(new Set(first.concat(second).map(row => row._id)).size,102);
    assert.equal((await get(path + '?before=' + (path === chat ? hidden.id : foreign.id))).status,400);
  }
  const { entries } = await (await get('/points?days=7&kind=credit')).json();
  assert.equal(entries.length,51);
  assert.ok(entries.every((p:{amount:number}) => p.amount > 0));
  await models.docs.insertMany(rows.map(i => ({ title: 'Book ' + i, owner: peer.id, status:'approved', type:'sale', price:100, createdAt })));
  const ids = new Set();
  for (const offset of [0, 60]) {
    const data = await (await get('/documents?sort=recent&limit=60&offset=' + offset)).json();
    for (const doc of data) ids.add(doc.id);
  }
  assert.equal(ids.size,102);
  const lookups: string[] = [];
  const before = mongoose.get('debug');
  try {
    mongoose.set('debug', (collection: string, method: string) => {
      if (collection === 'users' && ['find', 'findOne'].includes(method)) lookups.push(method);
    });
    const cards = await (await get('/documents?preview=1&limit=60')).json();
    assert.equal(cards.length, 60);
    assert.ok(cards.every((row: { owner: { id: string } }) => row.owner.id === peer.id));
    assert.deepEqual(lookups, ['find']);
  } finally {
    mongoose.set('debug', before ?? false);
  }
  assert.equal((await get('/documents?limit=1000')).status,400);
});
