// Kiểm thử quy trình khôi phục mật khẩu.
import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { models } from '../src/models.js';
import { hashToken } from '../src/modules/auth/session.js';

const port = process.env.EDUSHARE_TEST_MONGO_PORT;
test('password login and student Gmail recovery with a fake outbox', {skip: !port}, async t => {
  assert.match(port!, /^\d{1,5}$/);
  const db = 'test_reset_' + randomUUID().replaceAll('-', '');
  await connectDatabase('mongodb://127.0.0.1:' + port + '/' + db);
  const outbox: string[] = [];
  const server = createApp({secret:randomUUID(), async send(_email, code) { outbox.push(code); }}).listen(0,'127.0.0.1');
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server,'listening');
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const post = (path:string, data:unknown) => fetch(url + '/auth/' + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data),
  });
  const email = 'otp-student@gmail.com';
  const profile = {email:email.toUpperCase(),password:'start-2026',name:'Test',schoolId:'custom',region:'Đà Nẵng',customSchool:'Test',customMajor:'IT'};
  assert.equal((await post('register',{...profile,email:'otp@nowhere.invalid'})).status,400);
  const registration = await post('register',profile);
  assert.equal(registration.status,201);
  const {token} = await registration.json();
  assert.equal(outbox.length,0);
  const request = (value=email) => post('forgot-password',{email:value});
  const reset = (code:string) => post('reset-password',{email,code,password:'updated-2026'});
  const _id = hashToken(email);
  const allowResend = () => models.resets.updateOne({_id},{$set:{nextSend:new Date(0)}});
  await t.test('same response for unknown and ineligible addresses',async () => {
    await models.users.create({email:'blocked@gmail.com',status:'locked'});
    await models.users.create({email:'admin@gmail.com',role:'admin'});
    for (const address of ['unknown@gmail.com','blocked@gmail.com','admin@gmail.com']) {
      assert.deepEqual(await (await request(address)).json(),{retryAfter:60});
    }
    assert.equal(outbox.length,0);
  });
  await t.test('throttles concurrent requests and rejects after five wrong attempts',async () => {
    const result = await Promise.all([request(),request()]);
    assert.deepEqual(result.map(r=>r.status).sort(),[202,429]);
    assert.equal(outbox.length,1);
    assert.match(outbox[0],/^\d{6}$/);
    const wrong = outbox[0] === '000000' ? '111111' : '000000';
    for (let i=0;i<5;i++) assert.equal((await reset(wrong)).status,400);
    assert.equal((await reset(outbox[0])).status,400);
  });
  await t.test('expired and superseded codes cannot reset a password',async () => {
    await allowResend();
    assert.equal((await request()).status,202);
    const previous = outbox.at(-1)!;
    await allowResend();
    assert.equal((await request()).status,202);
    const latest = outbox.at(-1)!;
    if (previous !== latest) assert.equal((await reset(previous)).status,400);
    await models.resets.updateOne({_id},{$set:{expires:new Date(0)}});
    assert.equal((await reset(latest)).status,400);
  });
  await t.test('atomic single use, revocation and password login',async () => {
    await allowResend();
    assert.equal((await request()).status,202);
    await allowResend();
    assert.equal((await request()).status,202);
    const code = outbox.at(-1)!;
    await allowResend();
    assert.equal((await request()).status,429);
    const results = await Promise.all([reset(code),reset(code)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[204,400]);
    assert.equal((await reset(code)).status,400);
    assert.equal((await fetch(url + '/me',{headers:{Authorization:'Bearer ' + token}})).status,401);
    assert.equal((await post('login',profile)).status,401);
    assert.equal((await post('login',{email,password:'updated-2026'})).status,200);
    assert.equal(outbox.length,5);
  });
  await t.test('retired sign-in endpoints cannot issue sessions or trigger email', async () => {
    const sent = outbox.length;
    for (const route of ['google', 'google/prepare', 'google/mobile/confirm', 'google/mobile/claim']) {
      assert.equal((await post(route, {})).status, 404);
    }
    assert.equal((await fetch(url + '/auth/google/mobile')).status, 404);
    assert.equal(outbox.length, sent);
  });
  await t.test('a student without a password can recover the same account and balance', async () => {
    const email = 'existing-student@gmail.com';
    const student = await models.users.create({ email, points: 87 });
    const password = 'new-password-2026';
    const sent = outbox.length;
    assert.equal((await post('login', { email, password })).status, 401);
    assert.equal(outbox.length, sent);
    assert.equal((await request(email)).status, 202);
    assert.equal(outbox.length, sent + 1);
    assert.equal((await post('reset-password', { email, password, code: outbox.at(-1) })).status, 204);
    const response = await post('login', { email, password });
    assert.equal(response.status, 200);
    const { user } = await response.json();
    assert.equal(user.id, student.id);
    assert.equal(user.points, 87);
    assert.equal(outbox.length, sent + 1);
  });
});
