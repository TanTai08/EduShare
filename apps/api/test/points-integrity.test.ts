// Kiểm thử tính nhất quán giữa số dư EduPoints và sổ điểm.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/database.js';
import { models } from '../src/models.js';
import { createDeal, updateDeal } from '../src/modules/deals/service.js';

// Run on an isolated local replica set with EDUSHARE_TEST_MONGO_PORT set to its port.
const port = process.env.EDUSHARE_TEST_MONGO_PORT;
test('EduPoints integrity on a local MongoDB replica set', { skip: !port }, async t => {
  assert.match(port!, /^\d{1,5}$/);
  const db = 'test_points_' + randomUUID().replaceAll('-', '');
  await connectDatabase('mongodb://127.0.0.1:' + port + '/' + db);
  t.after(async () => {
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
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
});
