import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { models } from '../src/models.js';
import { hashPassword } from '../src/modules/auth/password.js';

const port = process.env.EDUSHARE_TEST_MONGO_PORT;
test('Google sign-in for students', {skip: !port}, async t => {
  assert.match(port!, /^\d{1,5}$/);
  const db = 'test_google_' + randomUUID().replaceAll('-', '');
  await connectDatabase('mongodb://127.0.0.1:' + port + '/' + db);
  const identities = new Map<string, unknown>();
  const server = createApp(undefined, async token => identities.get(token)).listen(0,'127.0.0.1');
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server,'listening');
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/auth/';
  const post = (body:object, route = 'google') => fetch(url + route, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
  });
  const prepare = (idToken:string) => post({idToken},'google/prepare');
  const identity = {sub:'subject-a', email:'demo@gmail.com', email_verified:true, name:'Demo'};
  identities.set('valid',identity);
  await t.test('rejects invalid or unverified identities and non-authoritative emails', async () => {
    assert.equal((await prepare('unknown')).status,401);
    identities.set('unverified',{...identity,email_verified:false});
    assert.equal((await prepare('unverified')).status,401);
    identities.set('third-party',{...identity,email:'student@example.org'});
    assert.equal((await prepare('third-party')).status,403);
  });
  await t.test('new Google user completes a valid profile and returns to the same account', async () => {
    assert.equal((await (await prepare('valid')).json()).action,'register');
    assert.equal(await models.users.countDocuments(),0);
    const input = {idToken:'valid',action:'register',name:'Test',role:'admin',email:'override@gmail.com'};
    assert.equal((await post(input)).status,400);
    const response = await post({...input,schoolId:'custom',region:'Đà Nẵng',customSchool:'Test',customMajor:'IT'});
    assert.equal(response.status,201);
    const {user,token} = await response.json();
    assert.ok(token);
    assert.equal(user.email,identity.email);
    assert.equal(user.role,'student');
    assert.ok(!('googleId' in user));
    assert.equal((await (await prepare('valid')).json()).action,'login');
    const repeat = await (await post({idToken:'valid',action:'login'})).json();
    assert.equal(repeat.user.id,user.id);
    assert.equal(await models.users.countDocuments(),1);
    identities.set('different',{...identity,sub:'subject-b'});
    assert.equal((await prepare('different')).status,409);
  });
  await t.test('linking requires the account password and preserves points and password login', async () => {
    const email = 'student@school.edu.vn';
    const password = 'demo-linking-password';
    const student = await models.users.create({email,points:87,password:await hashPassword(password)});
    identities.set('school',{...identity,sub:'school-id',hd:'school.edu.vn',email});
    assert.equal((await (await prepare('school')).json()).action,'link');
    const input = {idToken:'school',action:'link'};
    assert.equal((await post({...input,action:'login'})).status,409);
    assert.equal((await post({...input,password:'incorrect'})).status,403);
    assert.equal((await models.users.findById(student.id))?.googleId,undefined);
    const linked = await (await post({...input,password})).json();
    assert.equal(linked.user.id,student.id);
    assert.equal(linked.user.points,87);
    assert.equal((await post({email,password},'login')).status,200);
    assert.equal((await post({...input,action:'login'})).status,200);
    await models.users.updateOne({_id:student.id},{$set:{status:'locked'}});
    assert.equal((await post({...input,action:'login'})).status,403);
    await models.users.updateOne({_id:student.id},{$set:{status:'active',role:'admin'}});
    assert.equal((await prepare('school')).status,403);
  });
});
