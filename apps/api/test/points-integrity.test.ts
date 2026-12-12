import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { delta } from '../src/modules/points/service.js';
import { samplePdf } from '../src/demo-fixtures.js';
import { models } from '../src/models.js';
import { createSession } from '../src/modules/auth/session.js';
import { createDeal, updateDeal } from '../src/modules/deals/service.js';

// Run on an isolated local replica set with EDUSHARE_TEST_MONGO_PORT set to its port.
const port = process.env.EDUSHARE_TEST_MONGO_PORT;
test('EduPoints integrity on a local MongoDB replica set', { skip: !port }, async t => {
  assert.match(port!, /^\d{1,5}$/);
  const db = 'test_points_' + randomUUID().replaceAll('-', '');
  await connectDatabase('mongodb://127.0.0.1:' + port + '/' + db);
  const server = createApp().listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, 'listening');
  const member = (name: string, points: number, role = 'student') =>
    models.users.create({ name, email: name + '@example.org', region: 'Đà Nẵng', points, role });
  const seller = await member('seller', 0);
  const buyer = await member('buyer', 10);
  const other = await member('other', 15);
  const balance = async (id: string) => (await models.users.findById(id))!.points;
  const book = await models.docs.create({ owner: seller.id, type: 'points', price: 15, status: 'approved' });
  const input = { doc: book.id, location: 'Thư viện', time: '14:00 · 15/12/2031' };

  await t.test('short balance does not reserve a book and an exact balance can book immediately', async () => {
    await assert.rejects(createDeal(buyer, input), /cần thêm 5 điểm/);
    assert.equal(await models.deals.countDocuments({ doc: book.id }), 0);
    assert.equal(await balance(buyer.id), 10);
    const entry = await createDeal(other, input);
    assert.equal(await balance(other.id), 15);
    await updateDeal(other.id, entry.id, 'cancel');
  });

  await t.test('recheck both participants and funds before a hold, keep cancellation available', async () => {
    const entry = await createDeal(other, input);
    for (const person of [seller, other]) {
      await models.users.updateOne({ _id: person.id }, { status: 'restricted' });
      await assert.rejects(updateDeal(seller.id, entry.id, 'accept'), { status: 403 });
      assert.equal(await balance(other.id), 15);
      assert.equal(await models.points.countDocuments({ key: 'hold:' + entry.id }), 0);
      await models.users.updateOne({ _id: person.id }, { status: 'active' });
    }
    await models.users.updateOne({ _id: other.id }, { points: 10 });
    await assert.rejects(updateDeal(seller.id, entry.id, 'accept'), { status: 409 });
    await models.users.updateOne({ _id: other.id }, { points: 15 });
    await updateDeal(seller.id, entry.id, 'accept');
    assert.equal(await balance(other.id), 0);
    await models.users.updateOne({ _id: other.id }, { status: 'restricted' });
    await updateDeal(other.id, entry.id, 'cancel');
    await assert.rejects(updateDeal(seller.id, entry.id, 'cancel'), { status: 409 });
    assert.equal(await balance(other.id), 15);
  });

  const admin = (await createSession(await member('admin', 0, 'admin'))).token;
  const student = (await createSession(buyer)).token;
  async function post(path: string, token: string, body: object, expected = 200) {
    const result = await fetch('http://127.0.0.1:' + (server.address() as AddressInfo).port + path, {
      method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await result.json();
    assert.equal(result.status, expected, path + ' ' + (data.error || ''));
    return data;
  }
  const station = await models.printStations.create({ region: 'Đà Nẵng', pagePrice: 2000, active: true });
  const pdf = () => models.docs.create({ owner: seller.id, type: 'digital', status: 'approved', fileName: 'test.pdf', pdf: samplePdf() });
  await t.test('retired print service rejects new orders without charging the wallet', async () => {
    const doc = await pdf();
    await post('/print/orders', student, {
      station: station.id, doc: doc.id, points: 2, requestId: randomUUID(), duplex: false, binding: false,
    }, 410);
    assert.equal(await models.printOrders.countDocuments(), 0);
    assert.equal(await balance(buyer.id), 10);
  });
  // Seed historical orders directly. The public endpoint no longer creates them.
  const legacyPrint = (doc: string, points: number) => mongoose.connection.transaction(async session => {
    const [order] = await models.printOrders.create([{
      user: buyer.id, station: station.id, doc, points, requestId: randomUUID(), status: 'requested',
      pickupCode: randomUUID().replaceAll('-', ''), total: 2000 - points * 1000,
    }], { session });
    if (points) await delta(buyer.id, 'print:' + order.id, -points, 'Giảm giá in tài liệu', session);
    return order;
  });
  await t.test('removing a PDF refunds only pending print debits once, preserving ready orders', async () => {
    const doc = await pdf();
    const ready = await legacyPrint(doc.id, 1);
    await post('/admin/print/orders/' + ready._id + '/ready', admin, {});
    const order = await legacyPrint(doc.id, 2);
    const free = await legacyPrint(doc.id, 0);
    assert.equal(await balance(buyer.id), 7);
    const report = await models.reports.create({ doc: doc.id, user: buyer.id, status: 'pending' });
    const remove = (status: number) => post('/admin/reports/' + report.id + '/decision', admin, { action: 'remove', note: 'Gỡ' }, status);
    await remove(200);
    await remove(409);
    for (const id of [order._id, free._id]) {
      const cancelled = await models.printOrders.findById(id);
      assert.equal(cancelled?.status, 'cancelled');
      assert.equal(cancelled?.pickupCode, undefined);
      await post('/admin/print/orders/' + id + '/ready', admin, {}, 409);
    }
    await post('/print/redeem', admin, { code: order.pickupCode }, 404);
    await post('/print/redeem', admin, { code: ready.pickupCode });
    assert.equal(await balance(buyer.id), 9);
    assert.equal(await models.points.countDocuments({ key: 'refund:print:' + order._id, amount: 2 }), 1);
  });
  await t.test('two ready attempts on an old removed PDF cannot double refund', async () => {
    const doc = await pdf();
    const before = await balance(buyer.id);
    const order = await legacyPrint(doc.id, 2);
    await models.docs.updateOne({ _id: doc.id }, { status: 'removed' });
    const ready = () => post('/admin/print/orders/' + order._id + '/ready', admin, {}, 409);
    await Promise.all([ready(), ready()]);
    assert.equal(await balance(buyer.id), before);
    assert.equal((await models.printOrders.findById(order._id))?.status, 'cancelled');
  });
});
