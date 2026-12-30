// Kiểm thử xếp hạng và lọc tài liệu gợi ý.
import { addDemoReviews, cleanDemoComments } from '../src/demo-reviews.js';
import { communityDemoId } from '../src/demo-fixtures.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { danangBooks } from '../src/danang-books.js';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { models } from '../src/models.js';
import { createSession } from '../src/modules/auth/session.js';
import { recommend } from '../src/modules/recommendations/relevance.js';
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
  await models.users.updateMany({}, { customMajor: 'Luật', customSchool: 'VKU' });
  const cpp = await book(local.id, 'Giáo trình C++');
  await models.docs.updateOne({ _id: cpp.id }, { downloadCount: 50000 });
  const source = await book(local.id, 'Luật dân sự');
  const related = await book(local.id, 'Luat dan su');
  await models.docs.updateOne({ _id: related.id }, { title: 'Bài tập Luat dan su' });
  await book(other.id, 'Luật dân sự');
  const pending = await book(local.id, 'Luật dân sự', 'pending');
  const homepage = await (await call(token)).json();
  assert.deepEqual(new Set(homepage.items.map((d: { id: string }) => d.id)), new Set([source.id, related.id]));
  const similar = '?similar=' + source.id;
  const detail = await (await call(token, similar)).json();
  assert.deepEqual(detail.items.map((d: { id: string }) => d.id), [related.id]);
  assert.equal((await call(token, '?similar=' + pending.id)).status, 404);
  assert.equal((await call(token, '?similar=invalid')).status, 400);
  await call(token, '/events', { doc: related.id, kind: 'hide' });
  assert.deepEqual((await (await call(token, similar)).json()).items, []);

  // Duy Tân profile, no custom major. A saved networking PDF must not override the degree.
  const student = await member('hotel-student');
  const hotelToken = (await createSession(student)).token;
  const network = await book(local.id, 'Mạng máy tính');
  await models.users.updateOne({ _id: student.id }, {
    schoolId: 'duytan', majorId: 'quan-tri-khach-san', saved: [network.id],
  });
  for (const name of ['Giáo trình', 'Đề cương PDF', 'Đề cương PDF', 'Đề cương PDF']) {
    await models.docs.create({ owner: local.id, title: name + ' Mạng máy tính', subject: 'Mạng máy tính',
      status: 'approved', type: 'digital', downloadCount: 1000 });
  }
  const hotelFeed = async () => (await (await call(hotelToken)).json()).items;
  assert.deepEqual(await hotelFeed(), []);
  const reception = await book(local.id, 'Nghiệp vụ lễ tân');
  assert.deepEqual((await hotelFeed()).map((item: { id: string }) => item.id), [reception.id]);

  await t.test('Đà Nẵng degree profiles each find their four textbooks', async () => {
    const shelves = danangBooks();
    const books = shelves.flatMap(row => row.books);
    assert.equal(new Set(books.map(b => b.title)).size, 40);
    assert.ok(books.every(b => !/mẫu/i.test([b.title, b.description, b.condition].join(' ')) && b.cover.startsWith('data:image/jpeg')));
    assert.equal(new Set(books.map(b => b.cover)).size, 40);
    assert.ok(books.every(b => new URL(b.coverSource).protocol === 'https:'));
    await models.users.insertMany(shelves.map(row => row.user));
    await models.docs.insertMany(books);
    const accounts = shelves.map(row => row.user);
    const first = String(accounts[0]._id);
    await models.reviews.create({ _id: communityDemoId('review-buyer', 0), deal: new mongoose.Types.ObjectId().toString(),
      from: local.id, to: first, rating: 3, text: '[Mẫu] Sách đủ trang.' });
    const comment = await models.communityComments.create({ _id: communityDemoId('comment', 1), body: '[Mẫu] Cảm ơn bạn.' });
    const personal = await models.communityComments.create({ body: '[Mẫu] Đề thi.' });
    assert.equal(await cleanDemoComments(), 2);
    assert.equal(await cleanDemoComments(), 0);
    assert.equal((await models.communityComments.findById(comment.id))?.body, 'Cảm ơn bạn.');
    assert.equal((await models.communityComments.findById(personal.id))?.body, personal.body);
    assert.equal(await addDemoReviews(accounts), 9);
    assert.equal(await addDemoReviews(accounts), 0);
    const existing = await models.reviews.findOne({ to: first });
    assert.equal(existing?.rating, 3);
    assert.equal(existing?.text, 'Sách đủ trang.');
    const profile = await (await fetch(new URL('/users/' + accounts[1]._id, url))).json();
    assert.equal(profile.reviewCount, 1);
    assert.equal(profile.reviews[0].verified, false);
    assert.equal(profile.qrDeals, 0);
    assert.ok(profile.reviews[0].text && !/mẫu/i.test(profile.reviews[0].text));
    for (const { user, books: expected } of shelves) {
      await models.users.updateOne({ _id: student.id }, { schoolId: user.schoolId, majorId: user.majorId });
      const feed = await hotelFeed();
      const ids = new Set(feed.map((item: { id: string }) => item.id));
      for (const book of expected) {
        const row = feed.find((item: { id: string }) => item.id === String(book._id));
        assert.ok(row.ownerRating >= 3 && row.ownerRating <= 5);
      }
      assert.ok(expected.every(b => ids.has(String(b._id))), user.majorId);
      if (user.schoolId === 'duytan') assert.equal(ids.size, 5);
    }
  });
});

test('major and repeated subject interest outweigh school, seller and popularity', () => {
  const student = { major: 'Luật kinh tế', school: 'VKU' };
  const law = { id: 'law', title: 'Bài tập tình huống', subject: 'Luat dan su' };
  const cpp = { id: 'cpp', title: 'Giáo trình C++', subject: 'Lập trình', downloads: 99999, ...student };
  const other = { id: 'cpp2', title: 'Java', subject: 'Lap trinh' };
  const python = { id: 'py', title: 'Python', subject: 'Lập trình' };
  const pool = [law, cpp, other, python];
  const ids = new Set([law.id, cpp.id]);
  const seen: Signal = { id: other.id, kind: 'view', at: now };
  const suggest = (events: Signal[]) => recommend(pool, ids, events, student, undefined, undefined, now).map(row => row.id);
  assert.deepEqual(suggest([]), ['law']);
  assert.deepEqual(suggest([seen, seen]), ['law']);
  assert.deepEqual(suggest([seen, { ...seen, id: 'py' }]), ['law']);
  assert.deepEqual(suggest([{ ...seen, kind: 'save' }]), ['law']);
  assert.deepEqual(suggest([{ ...seen, kind: 'save', at: now - 91 * 86400000 }]), ['law']);
  assert.deepEqual(suggest([seen, { ...seen, id: 'py' }, { ...seen, kind: 'hide' }]), ['law']);
  assert.deepEqual(recommend(pool, new Set(['cpp']), [], student), []);
  assert.equal(recommend(pool, ids, [], { major: 'Công nghệ thông tin' })[0].id, 'cpp');
});

test('hotel management prioritizes familiar courses within the degree and limits repeated suggestions', () => {
  const items = ['Slide', 'Đề cương', 'ĐỀ CƯƠNG', 'Bài tập', 'Ôn tập', 'Mạng máy tính', 'TCP/IP', 'Mạng LAN', 'Toán A', 'Toán B', 'Toán C']
    .map((title, i) => ({ id: String(i), title, subject: i === 4 ? 'Nghiệp vụ buồng' :
      i < 4 ? 'Lễ tân' : i < 8 ? 'Mạng máy tính' : 'Toán cơ bản' }));
  const events: Signal[] = ['5','6','8','9','0'].map(id => ({ id, kind: 'view', at: now }));
  events.push({ id: '0', kind: 'download', at: now });
  const ids = new Set(['1','2','3','4','7','10']);
  const rows = recommend(items, ids, events, { major: 'Quản trị khách sạn' }, undefined, undefined, now);
  assert.deepEqual(rows.map(r => items[Number(r.id)].subject), ['Lễ tân','Lễ tân','Nghiệp vụ buồng','Toán cơ bản']);
  assert.ok(rows.some(r => r.id === '3'));
  assert.ok(recommend(items, ids, events, { major: 'CNTT' }).some(r => r.id === '7'));
});
