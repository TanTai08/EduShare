// Kiểm thử các luồng nghiệp vụ xuyên suốt ứng dụng.
import { danangBooks } from '../src/danang-books.js';
import { seedDanangAdmin } from '../src/danang-admin.js';
import { createCanvas } from '@napi-rs/canvas';
import { processNext } from '../src/modules/moderation/worker.js';
import { config,initial } from '../src/modules/moderation/queue.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { models } from '../src/models.js';
import { createSession } from '../src/modules/auth/session.js';
import { expireRequests, reconcileRemovedDeals, updateDeal } from '../src/modules/deals/service.js';

const port = process.env.EDUSHARE_TEST_MONGO_PORT;
delete process.env.CLOUDINARY_API_SECRET;
delete process.env.GEMINI_API_KEY;
test('Student and admin flows on an isolated replica set', { skip: !port }, async t => {
  assert.match(port!, /^\d{1,5}$/);
  const db = 'test_flows_' + randomUUID().replaceAll('-', '');
  await connectDatabase('mongodb://127.0.0.1:' + port + '/' + db);
  const server = createApp().listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  async function member(name: string, role = 'student') {
    const user = await models.users.create({ name, email: name + '@example.org', points: 50, region: 'Đà Nẵng', role });
    const { token } = await createSession(user);
    return { id: user.id, token, async call(path: string, data?: unknown, status = 200, method = data ? 'POST' : 'GET') {
      const response = await fetch(url + path, { method, body: JSON.stringify(data),
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } });
      const result = await response.json().catch(() => null);
      assert.equal(response.status, status, path + ' ' + JSON.stringify(result?.error));
      return result;
    } };
  }
  const admin = await member('admin', 'admin'), seller = await member('seller'), buyer = await member('buyer'), other = await member('other');
  await t.test('members register themselves and only admins see the private member details', async () => {
    await admin.call('/admin/users', {}, 404);
    await buyer.call('/admin/users/' + seller.id, undefined, 403);
    const profile = await admin.call('/admin/users/' + seller.id);
    assert.equal(profile.points, 50);
    assert.equal(profile.email, 'seller@example.org');
    assert.ok(!('password' in profile));
    const publicProfile = await buyer.call('/users/' + seller.id);
    assert.ok(!('points' in publicProfile || 'email' in publicProfile));
    await admin.call('/admin/handoff/places', undefined, 404);
    await buyer.call('/handoff/places', undefined, 404);
  });
  const book = (owner = seller.id, status = 'approved') =>
    models.docs.create({ owner, type: 'points', title: 'Lập trình', price: 15, status });
  await t.test('recent listings keep order, expose public seller ratings and omit unpublished documents', async () => {
    const owner = await member('recent-owner');
    await models.users.updateOne({ _id: owner.id }, { customSchool: 'Trường mẫu' });
    const first = await book(owner.id), second = await book(owner.id), pending = await book(owner.id, 'pending');
    await models.reviews.create({ deal: randomUUID(), from: buyer.id, to: owner.id, rating: 5 });
    const rows = await buyer.call('/documents/viewed?ids=' + [second.id, pending.id, first.id, second.id].join(','));
    assert.deepEqual(rows.map((row: { id: string }) => row.id), [second.id, first.id]);
    assert.equal(rows[0].ownerRating, 5);
    assert.equal(rows[0].owner.school, 'Trường mẫu');
    assert.equal(rows[0].owner.region, 'Đà Nẵng');
    assert.ok(!('email' in rows[0].owner));
    await buyer.call('/documents/viewed?ids=' + Array(13).fill(first.id).join(','), undefined, 400);
  });
  const request = (doc: string, status = 201) => buyer.call('/deals', { doc, location: 'Thư viện', time: '14:00 · 15/12/2099' }, status);
  const accept = (id: string, status = 200) => seller.call('/deals/' + id + '/action', { action: 'accept' }, status);
  const qr = (id: string, status = 200) => seller.call('/deals/' + id + '/qr', {}, status);
  const scan = (id: string, code: string, status = 200) => buyer.call('/deals/' + id + '/scan', { code }, status);
  async function remove(doc: string) {
    const report = await other.call('/reports', { doc, reason: 'Sai mô tả', description: 'Cần kiểm tra' }, 201);
    await admin.call('/admin/reports/' + report._id + '/decision', { action: 'remove', note: 'Đã xác minh' });
  }
  const visible = async (id: string) => (await other.call('/documents')).some((d: { id: string }) => d.id === id);

  await t.test('removal before acceptance cancels the request and prevents reservation', async () => {
    const doc = await book();
    const { _id } = await request(doc.id);
    assert.equal(await visible(doc.id), false);
    assert.equal((await other.call('/documents/' + doc.id)).reservation, 'requested');
    await remove(doc.id);
    await accept(_id, 409);
    assert.equal((await models.deals.findById(_id))?.status, 'cancelled');
    assert.equal((await buyer.call('/points')).balance, 50);
  });

  await t.test('removal releases held points exactly once and revokes issued QR', async () => {
    const doc = await book();
    const { _id } = await request(doc.id);
    await accept(_id);
    const { code } = await qr(_id);
    assert.equal((await buyer.call('/points')).held, 15);
    assert.equal(await visible(doc.id), false);
    await remove(doc.id);
    await qr(_id, 409);
    await scan(_id, code, 409);
    await buyer.call('/deals/' + _id + '/action', { action: 'cancel' }, 409);
    const wallet = await buyer.call('/points');
    assert.equal(wallet.balance, 50);
    assert.equal(wallet.held, 0);
    assert.equal(await models.points.countDocuments({ key: 'refund:' + _id }), 1);
    assert.equal((await models.deals.findById(_id).select('+qrHash'))?.qrHash, undefined);
  });

  await t.test('expired requests release books on accept and in background', async () => {
    for (const sweep of [true, false]) {
      const doc = await book();
      const { _id } = await request(doc.id);
      await models.deals.updateOne({ _id }, { time: '10:00 · 01/01/2020' });
      if (sweep) await expireRequests();
      await accept(_id, 409);
      assert.equal(await visible(doc.id), true);
      assert.equal((await buyer.call('/points')).held, 0);
    }
  });

  await t.test('rescheduling requires both parties, invalidates old QR and keeps one hold', async () => {
    const doc = await book();
    const { _id } = await request(doc.id);
    await accept(_id);
    const { code } = await qr(_id);
    const path = '/deals/' + _id + '/time';
    const time = '10:00 · 16/12/2099';
    await buyer.call(path, { action: 'propose', time });
    await buyer.call(path, { action: 'agree', time }, 409);
    assert.equal((await seller.call(path, { action: 'agree', time })).time, time);
    assert.equal((await buyer.call('/points')).held, 15);
    await scan(_id, code, 409);
    await remove(doc.id);
    assert.equal((await buyer.call('/points')).balance, 50);
  });

  await t.test('older removed listings are reconciled once, even across restarts', async () => {
    const doc = await book();
    const { _id } = await request(doc.id);
    await accept(_id);
    await models.docs.updateOne({ _id: doc.id }, { status: 'removed' });
    await qr(_id, 409);
    await reconcileRemovedDeals();
    await reconcileRemovedDeals();
    assert.equal((await buyer.call('/points')).balance, 50);
    assert.equal(await models.points.countDocuments({ key: 'refund:' + _id }), 1);
  });

  await t.test('concurrent cancellation and removal cannot double refund', async () => {
    const doc = await book();
    const { _id } = await request(doc.id);
    await accept(_id);
    await Promise.all([remove(doc.id), updateDeal(buyer.id, _id, 'cancel').catch(error => assert.equal(error.status, 409))]);
    assert.equal((await buyer.call('/points')).balance, 50);
    assert.equal(await models.points.countDocuments({ key: 'refund:' + _id }), 1);
  });

  await t.test('active deals survive history pagination and completed sales survive removal', async () => {
    const doc = await book();
    const { _id } = await request(doc.id);
    await accept(_id);
    await models.deals.insertMany(Array.from({ length: 76 }, () => ({ buyer: buyer.id, seller: other.id,
      status: 'cancelled', doc: new mongoose.Types.ObjectId().toString() })));
    const first = await buyer.call('/deals');
    assert.equal(first.length, 76);
    assert.equal(first[0]._id, _id);
    const next = await buyer.call('/deals?before=' + first.at(-1)._id);
    assert.ok(next.length > 0);
    assert.equal(new Set([...first, ...next].map(d => d._id)).size, first.length + next.length);
    await scan(_id, (await qr(_id)).code);
    await remove(doc.id);
    assert.equal((await models.deals.findById(_id))?.status, 'completed');
    assert.equal((await buyer.call('/points')).balance, 37);
  });

  await t.test('locked accounts cannot publish through single or bulk approval', async () => {
    const owner = await member('locked');
    const doc = await book(owner.id, 'pending'), live = await book(owner.id);
    await admin.call('/admin/users/' + owner.id + '/status', { status: 'locked', reason: 'Kiểm tra' }, 200, 'PATCH');
    await admin.call('/admin/posts/' + doc.id + '/decision', { decision: 'approved' }, 409);
    await admin.call('/admin/posts/bulk-approve', { ids: [doc.id] }, 409);
    assert.equal((await models.docs.findById(doc.id))?.status, 'pending');
    assert.equal(await visible(live.id), false);
  });

  await t.test('unread messages are scoped to recipient, peer and last displayed message', async () => {
    const recipient = await member('inbox');
    const send = (sender: typeof seller) => sender.call('/chat/' + recipient.id, { text: 'Xin chào' }, 201);
    const first = await send(seller);
    const second = await send(seller);
    await send(other);
    const count = async () => (await recipient.call('/notifications/summary')).messages;
    assert.equal(await count(), 3);
    await other.call('/chat/' + seller.id + '/read', { through: first._id }, 404);
    await recipient.call('/chat/' + seller.id + '/read', { through: first._id }, 204);
    assert.equal(await count(), 2);
    await recipient.call('/chat/' + seller.id + '/read', { through: second._id }, 204);
    assert.equal(await count(), 1);
    const doc = await book(recipient.id);
    const log = await models.moderationLog.create({ kind: 'post', target: doc.id, action: 'approved' });
    const deal = await models.deals.create({ buyer: recipient.id, seller: seller.id, status: 'requested', doc: doc.id });
    const { ids } = await recipient.call('/notifications/summary');
    assert.deepEqual(ids, [log.id, deal.id + ':' + deal.updatedAt.toISOString()]);
    await models.deals.collection.updateOne({ _id: deal._id }, { $unset: { updatedAt: 1 } });
    assert.deepEqual(await recipient.call('/notifications/summary'), { messages: 1, ids: [log.id, deal.id + ':'] });
  });

  await t.test('community allows switching and clearing the four reactions', async () => {
    const post = await models.communityPosts.create({ author: other.id, scope: 'national', body: 'Xin tài liệu', topic: 'books' });
    for (const kind of ['insightful', 'like', 'haha', 'angry', null]) {
      await buyer.call('/community/' + post.id + '/reaction', { kind }, 204, 'PUT');
      const votes = await models.communityReactions.find({ post: post.id, user: buyer.id });
      assert.deepEqual(votes.map(vote => vote.kind), kind ? [kind] : []);
      const feed = await buyer.call('/community?scope=national');
      const item = feed.find((row: { id: string }) => row.id === post.id);
      assert.deepEqual(item.reactions, kind ? [{ kind, count: 1, mine: true }] : []);
    }
  });

  await t.test('latest comments and all earlier pages are reachable', async () => {
    const post = await models.communityPosts.create({ author: other.id, scope: 'national', body: 'Hỏi', topic: 'books' });
    const path = '/community/' + post.id + '/comments';
    await models.communityComments.insertMany(Array.from({ length: 150 }, (_, i) => ({ post: post.id, author: other.id, body: String(i) })));
    const last = await buyer.call(path, { body: 'Bình luận mới' }, 201);
    const recent = await buyer.call(path + '?limit=50');
    assert.equal(recent.at(-1).id, last.id);
    const older = await buyer.call(path + '?before=' + recent[0].id);
    assert.equal(new Set([...older, ...recent].map(row => row.id)).size, 151);
  });

  await t.test('approved PDFs render and download unchanged until removal', async () => {
    const pdf = await readFile(new URL('../../../docs/recommendations/EduShare.pdf', import.meta.url));
    const doc = await models.docs.create({ owner: seller.id, type: 'digital', status: 'approved',
      fileName: 'learning.pdf', fileFormat: 'pdf', pdf });
    const path = '/study/' + doc.id;
    assert.equal((await buyer.call(path + '/page-count')).pageCount, 3);
    const page = await fetch(url + path + '/pages/1');
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('content-type'), 'image/png');
    await page.arrayBuffer();
    const file = url + '/documents/' + doc.id + '/pdf?download=1';
    const download = await fetch(file);
    assert.match(download.headers.get('content-disposition') || '', /attachment/);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf);
    await remove(doc.id);
    assert.equal((await fetch(file)).status, 404);
  });

  await t.test('study links validated sources, retries after failure and caches only AI summaries', async t => {
    const doc = await models.docs.create({ owner: seller.id, type: 'digital', status: 'approved', fileName: 'study.pdf', fileFormat: 'pdf', pdf: Buffer.from('%PDF-1.4') });
    const pages = Array.from({length: 20}, (_, i) => ({ page: i + 1, text: 'Nội dung ' + (i + 1) }));
    await models.study.create({ doc: doc.id, pageCount: pages.length, pages });
    const path = '/study/' + doc.id;
    const fallback = await buyer.call(path);
    assert.equal(fallback.mode, 'extract');
    assert.equal(fallback.summary.at(-1), 'Trang 20 · Nội dung 20');
    process.env.GEMINI_API_KEY = 'test-only';
    t.after(() => { delete process.env.GEMINI_API_KEY; });
    const request = globalThis.fetch;
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
      if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return request(url, options);
      if (++calls === 1) return new Response('{}', { status: 503 });
      const text = JSON.stringify({ summary: [{page: calls === 2 ? 19 : 20, text: 'Kết luận'}] });
      return Response.json({ candidates: [{content: {parts: [{text}]}}] });
    });
    assert.equal((await buyer.call(path)).mode, 'extract');
    // Page 19 exists, but was not part of the 18 pages sent to Gemini.
    assert.equal((await buyer.call(path)).mode, 'extract');
    const result = await buyer.call(path);
    assert.deepEqual(result, {mode: 'gemini', summary: ['Trang 20 · Kết luận'], pageCount: 20});
    assert.deepEqual(await buyer.call(path), result);
    assert.equal(calls, 3);
  });
  await t.test('digital reporting and cached summary remain, retired routes give no points', async () => {
    const doc = await models.docs.create({ owner: seller.id, type: 'digital', status: 'approved', fileName: 'notes.pdf', fileFormat: 'pdf', pdf: Buffer.from('%PDF-1.4') });
    await models.study.create({ doc: doc.id, summary: ['Tóm tắt'], pageCount: 1, pages: [{ page: 1, text: 'Học liệu' }] });
    const path = '/study/' + doc.id;
    const before = (await buyer.call('/points')).balance;
    assert.deepEqual(await buyer.call(path), { summary: ['Tóm tắt'], mode: 'gemini', pageCount: 1 });
    for (const suffix of ['/quiz', '/ask']) await buyer.call(path + suffix, {}, 404);
    assert.equal((await buyer.call('/points')).balance, before);
    await remove(doc.id);
  });
  await t.test('physical copies serialize per seller and allow relisting after sale', async () => {
    const data={type:'sale',category:'Sách',price:25000,title:'Cơ sở toán học',subject:'Toán học',description:'Giáo trình dùng cho năm nhất',cover:'data:image/png;base64,YWJj',condition:'Còn mới'};
    const outcomes=await Promise.allSettled([seller.call('/documents',data,201),seller.call('/documents',data,201)]);
    assert.equal(outcomes.filter(o=>o.status==='fulfilled').length,1);
    await seller.call('/documents',{...data,title:'CƠ SỞ   TOÁN HỌC!'},409);
    await other.call('/documents',data,201);
    const doc=await models.docs.findOneAndUpdate({title:data.title,owner:seller.id},{status:'approved'});
    await seller.call('/documents',{...data,type:'points',price:20},409);
    await models.deals.create({doc:doc!.id,seller:seller.id,buyer:buyer.id,status:'completed'});
    await seller.call('/documents',data,201);
  });
  await t.test('AI manual, fail closed, auto-approval and replays',async()=>{
    const good=async()=>({content:0,quality:0,mismatch:0,issues:[],complete:true});
    const pending=await models.moderationJobs.find();
    assert.equal(pending.length,3);
    await processNext(good);
    assert.equal(await models.moderationJobs.countDocuments({auto:true}),0);
    await config();
    await models.moderationConfigs.updateOne({_id:'policy'},{settings:{...initial,mode:'auto',sample:0}});
    await processNext(async()=>undefined);
    await processNext(good);
    assert.equal(await processNext(good),false);
    assert.equal(await models.moderationJobs.countDocuments({auto:true}),1);
    assert.equal(await models.moderationLog.countDocuments({actor:'AI',action:'approved'}),1);
    const approved = await models.moderationLog.findOne({actor:'AI',action:'approved'});
    assert.ok(!(await models.docs.findById(approved!.target))?.feedback);
    assert.doesNotMatch(approved?.note || '', /Tự duyệt theo cấu hình/);
    assert.equal(await models.moderationJobs.countDocuments({'result.error':true}),1);
  });
  await t.test('legacy AI approvals hide policy labels and retain PDF rewards', async () => {
    const owner = await member('legacy-feedback');
    const doc = await book(owner.id);
    const feedback = 'Tự duyệt theo cấu hình v5';
    const reward = 'Thưởng PDF 5 EduPoints.';
    await models.docs.updateOne({_id:doc.id}, {feedback});
    const log = await models.moderationLog.create({actor:'AI', target:doc.id, kind:'post', action:'approved', note:feedback+' '+reward});
    assert.equal((await owner.call('/documents/mine'))[0].feedback, '');
    assert.equal((await owner.call('/notifications/moderation'))[0].note, reward);
    assert.equal((await admin.call('/admin/posts/'+doc.id)).history[0].note, reward);
    assert.equal((await models.moderationLog.findById(log.id))?.note, feedback+' '+reward);
  });
  await t.test('a PDF is approved once and a renamed copy is held without a second reward',async()=>{
    const pdf=await readFile(new URL('../../../docs/recommendations/EduShare.pdf',import.meta.url));
    const data={type:'digital',title:'Hệ thống gợi ý',subject:'Học máy',description:'Giới thiệu hệ thống gợi ý tài liệu',fileName:'demo.pdf',pdf:pdf.toString('base64')};
    const first=await seller.call('/documents',data,201);
    const good=async()=>({content:0,quality:0,mismatch:0,issues:[],complete:true});
    await Promise.all([processNext(good),processNext(good)]);
    const record=await models.moderationJobs.findById(first.id);
    assert.equal(record?.auto,true,JSON.stringify(record?.result));
    assert.equal(await models.points.countDocuments({key:'document:'+first.id}),1);
    const second=await other.call('/documents',{...data,fileName:'copy.pdf'},201);
    await processNext(good);
    assert.equal((await models.moderationJobs.findById(second.id))?.priority,3);
    const cards = await admin.call('/admin/posts?cards=1&status=pending');
    const copy = cards.rows.find((r: {id:string}) => r.id === second.id);
    assert.deepEqual(copy.risk, {score:100,tier:3});
    assert.equal(copy.pdfThumbnail, undefined);
    assert.equal(copy.job, undefined);
    assert.equal((await models.docs.findById(second.id))?.status,'pending');
    await admin.call('/admin/posts/'+second.id+'/decision',{decision:'approved'});
    assert.equal(await models.points.countDocuments({key:'document:'+second.id}),0);
  });
  await t.test('AI metrics count committed runs once, include errors and protect private data', async () => {
    const path='/admin/screening/metrics';
    await buyer.call(path,undefined,403);
    await admin.call(path+'?from=2026-02-30&to=2026-03-01',undefined,400);
    await admin.call(path+'?days=0',undefined,400);
    const metrics=await admin.call(path+'?days=7');
    const sum=(key:string)=>metrics.daily.reduce((n:number,row:Record<string,number>)=>n+row[key],0);
    assert.equal(await models.moderationJobs.countDocuments({state:'obsolete'}),1);
    assert.equal(sum('total'),4);
    assert.equal(sum('auto'),2);
    assert.equal(sum('failed'),1);
    assert.equal(metrics.flags.find((v:{_id:string})=>v._id==='duplicate')?.count,1);
    assert.equal(metrics.tiers.find((v:{_id:number})=>v._id===3)?.count,1);
    assert.deepEqual((await admin.call(path+'?from=2000-01-01&to=2000-01-01')).daily,[]);
    assert.ok(!JSON.stringify(metrics).includes(seller.id));
  });
  await t.test('only admins can inspect AI evidence or version policies',async()=>{
    const path='/admin/screening';
    await buyer.call(path,undefined,403);
    const data=await admin.call(path+'?filter=auto');
    assert.equal(data.total,2);
    assert.ok(!data.rows[0].job.token);
    await models.moderationConfigs.updateOne({_id:'policy'}, {settings:{...initial,mode:'shadow'}});
    const cfg=await admin.call(path+'/config');
    assert.equal(cfg.settings.mode,'manual');
    await admin.call(path+'/config',{...cfg,settings:{...cfg.settings,mode:'shadow'}},400);
    await admin.call(path+'/config',{...cfg,settings:{...cfg.settings,maxAuto:99}},400);
    await admin.call(path+'/config',{...cfg,settings:initial});
    await admin.call(path+'/config',cfg,409);
    const doc=await book(seller.id,'pending');
    await admin.call(path+'/'+doc.id+'/retry',{});
    await admin.call(path+'/'+doc.id+'/retry',{},409);
  });
  await t.test('manual scans respect manual, then eligible recommendations publish once',async()=>{
    const url='/admin/screening/batch';
    const doc=await models.docs.create({owner:other.id,title:'Toán ứng dụng',type:'sale',status:'pending',cover:'data:image/png;base64,AQ=='});
    const approved=await book();
    const ids=[doc.id,approved.id,doc.id];
    await buyer.call(url,{ids},403);
    await admin.call(url,{ids:[]},400);
    await models.moderationConfigs.updateOne({_id:'policy'},{settings:{...initial,mode:'off'}});
    await admin.call(url,{ids},409);
    await models.moderationConfigs.updateOne({_id:'policy'},{settings:initial});
    assert.equal((await admin.call(url,{ids})).queued,1);
    assert.equal((await admin.call(url,{ids})).queued,0);
    const good=async()=>({content:0,quality:0,mismatch:0,issues:[],complete:true});
    while(await processNext(good)) {}
    assert.equal((await models.moderationJobs.findById(doc.id))?.priority,0);
    const recommended=await admin.call('/admin/screening?filter=recommended&q='+encodeURIComponent('Toán ứng dụng'));
    assert.equal(recommended.total,1);
    assert.equal(recommended.rows[0].job.reviewOnly,false);
    assert.equal(recommended.rows[0].id,doc.id);
    assert.equal(recommended.rows[0].cover,doc.cover);
    assert.ok(!('pdf' in recommended.rows[0]));
    assert.equal((await models.docs.findById(doc.id))?.status,'pending');
    assert.equal((await admin.call(url,{ids})).queued,0);
    assert.equal(await models.moderationJobs.findById(approved.id),null);
    await models.moderationJobs.updateOne({_id:doc.id},{reviewOnly:true,sampled:true});
    await models.moderationConfigs.updateOne({_id:'policy'},{settings:{...initial,mode:'auto',sample:100}});
    assert.equal(await processNext(async()=>{throw Error('should reuse analysis')}),true);
    assert.equal((await models.docs.findById(doc.id))?.status,'approved');
    assert.equal(await processNext(good),false);
    const next=await models.docs.create({owner:other.id,title:'Số học',type:'sale',status:'pending',cover:'data:image/png;base64,Ag=='});
    await admin.call(url,{ids:[next.id]});
    await processNext(good);
    assert.equal((await models.docs.findById(next.id))?.status,'approved');
    const flag=await models.docs.create({owner:other.id,title:'Hình học',type:'sale',status:'pending',cover:'data:image/png;base64,Aw=='});
    await admin.call('/admin/screening/'+flag.id+'/retry',{});
    await processNext(async()=>({...await good(),issues:[{page:null,reason:'Ảnh mờ'}]}));
    assert.equal((await models.docs.findById(flag.id))?.status,'pending');
    await models.moderationJobs.updateOne({_id:flag.id},{priority:2,'result.score':35});
    const legacy=await admin.call('/admin/screening?q='+encodeURIComponent('Hình học'));
    assert.equal(legacy.rows[0].job.priority,1);
    assert.equal((await admin.call('/admin/posts/'+flag.id)).job.priority,1);
    assert.equal(await processNext(good),false);
  });
  await t.test('transaction oversight is private, versioned and cannot change wallets',async()=>{
    const path='/admin/transactions';
    await seller.call(path,undefined,403);
    const doc=await book();
    const deal=await request(doc.id);
    await accept(deal._id);
    const list=await admin.call(path+'?q='+deal._id);
    assert.equal(list.total,1);
    assert.equal(list.rows[0].sellerName,'seller');
    assert.ok(!('qrHash' in list.rows[0]));
    const detail=path+'/'+deal._id;
    const data=await admin.call(detail);
    assert.equal(data.entries[0].amount,-15);
    const open={action:'open',note:'Kiểm tra thời gian hẹn',version:0};
    await buyer.call(detail+'/dispute',open,403);
    const before=await buyer.call('/points');
    await admin.call(detail+'/dispute',open);
    await admin.call(detail+'/dispute',open,409);
    assert.equal((await admin.call(path+'?status=disputed')).total,1);
    await admin.call(detail+'/dispute',{action:'resolve',version:1,note:'Đã đối chiếu'});
    assert.equal((await admin.call(detail)).history.length,2);
    assert.equal((await buyer.call('/points')).balance,before.balance);
    await buyer.call('/admin/ledger',undefined,403);
    const ledger=await admin.call('/admin/ledger?q='+deal._id);
    assert.equal(ledger.total,1);
    assert.equal(ledger.rows[0].balanceAfter,before.balance);
    await buyer.call('/deals/'+deal._id+'/action',{action:'cancel'});
    const refunded=await admin.call('/admin/ledger?q='+deal._id+'&status=refund');
    assert.equal(refunded.rows[0].balanceAfter,before.balance+15);
    assert.equal(refunded.counts.held,ledger.counts.held-15);
    const key='document:'+doc.id;
    await models.points.create([{user:buyer.id,amount:2,key},{user:buyer.id,amount:2,key:key+':legacy'}]);
    const dup=await admin.call('/admin/ledger');
    assert.ok(dup.duplicates.some((d:{n:number})=>d.n===2));
  });

  await t.test('school statistics include empty schools, custom names and independent lists', async () => {
    const path = '/admin/stats/schools';
    await seller.call(path, undefined, 403);
    await seller.call(path+'/vku/posts', undefined, 403);
    const first = await member('school-first'), second = await member('school-second');
    await models.users.updateMany({_id:{$in:[first.id,second.id]}},{schoolId:'custom',customSchool:'Cao đẳng mẫu',region:'Huế',customMajor:'Tin học'});
    await models.docs.create([
      {owner:first.id,title:'Đại số',status:'approved',type:'digital',approvedAt:new Date(),pdf:Buffer.from('private')},
      {owner:first.id,title:'Cũ',status:'approved',type:'digital',approvedAt:new Date(0)},
      {owner:second.id,title:'Chờ',status:'pending',submittedAt:new Date()},
      {owner:second.id,title:'Gỡ',status:'removed',approvedAt:new Date()},
    ]);
    const third = await member('school-third');
    await models.users.updateOne({_id:third.id},{schoolId:'custom',customSchool:'Cao đẳng mẫu',region:'Đà Nẵng'});
    const all = await admin.call(path);
    assert.equal(all.regions.length,63);
    assert.ok(all.rows.length>=289);
    assert.ok(all.rows.some((r:School)=>r.id==='vku'));
    type School = { id: string; name: string; region: string; members: number; posts: number; pending: number };
    const custom = all.rows.filter((r:School)=>r.name==='Cao đẳng mẫu');
    assert.equal(custom.length,2);
    const school = custom.find((r:School)=>r.region==='Huế');
    assert.deepEqual([school.members,school.posts,school.pending],[2,2,1]);
    assert.equal((await admin.call(path+'?days=7')).rows.find((r:School)=>r.id===school.id).posts,1);
    await seller.call('/admin/filter-options',undefined,403);
    const options = await admin.call('/admin/filter-options');
    assert.ok(options.find((r:School)=>r.id===school.id).majors.includes('Tin học'));
    const scope = '?region='+encodeURIComponent('Huế')+'&school='+school.id;
    const summary = await admin.call('/admin/overview'+scope+'&trend=1&period=7');
    assert.equal(summary.users,2);
    assert.equal(summary.timeline.length,7);
    assert.equal(summary.pending,1);
    assert.equal((await admin.call('/admin/users'+scope+'&major=missing')).total,0);
    assert.equal((await admin.call('/admin/users'+scope+'&major='+encodeURIComponent('Tin học'))).total,2);
    assert.equal((await admin.call('/admin/posts'+scope+'&status=pending')).total,summary.pending);
    assert.equal((await admin.call('/admin/screening'+scope+'&filter=pending')).counts.pending,1);
    assert.equal((await admin.call('/admin/users?school='+school.id+'&region='+encodeURIComponent('Đà Nẵng'))).total,0);
    await admin.call('/admin/overview?from=2026-02-30&to=2026-03-01',undefined,400);
    await admin.call('/admin/posts?from=2026-03-02&to=2026-03-01',undefined,400);
    const boundary = await models.docs.create({ owner:first.id,status:'revision',title:'Mốc ngày',submittedAt:new Date('2020-01-01T17:00:00Z') });
    for (const [date,n] of [['2020-01-01',0],['2020-01-02',1]] as const) {
      const range=scope+'&from='+date+'&to='+date;
      assert.equal((await admin.call('/admin/posts'+range+'&status=revision')).total,n);
      assert.equal((await admin.call('/admin/overview'+range)).revision,n);
      assert.equal((await admin.call('/admin/screening'+range)).counts.total,n);
    }
    await models.docs.deleteOne({_id:boundary.id});
    const url = path+'/'+school.id;
    const members = await admin.call(url+'/members?limit=1&page=2');
    assert.equal(members.total,2);
    assert.equal(members.rows[0].major,'Tin học');
    assert.equal(members.rows[0].email,undefined);
    const files = await admin.call(url+'/posts?days=7');
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
    const current='?from='+today+'&to='+today;
    const rangeSchool=(await admin.call(path+current)).rows.find((r:School)=>r.id===school.id);
    assert.equal(rangeSchool.posts,(await admin.call(url+'/posts'+current+'&export=1')).total);
    assert.equal(rangeSchool.members,(await admin.call(url+'/members'+current)).total);
    const leap=await admin.call('/admin/stats?from=2024-02-29&to=2024-03-01');
    assert.deepEqual(leap.timeline.map((d:{date:string})=>d.date),['2024-02-29','2024-03-01']);
    assert.equal(leap.from,'2024-02-28T17:00:00.000Z');
    assert.equal(leap.to,'2024-03-01T17:00:00.000Z');
    for(const endpoint of [path,url+'/posts','/admin/stats','/admin/transactions','/admin/ledger']){
      await admin.call(endpoint+'?from=2026-01-02&to=2026-01-01',undefined,400);
      await admin.call(endpoint+'?from=2026-01-02',undefined,400);
      await admin.call(endpoint+current+'&days=7',undefined,400);
    }
    assert.equal(files.total,1);
    assert.equal(files.rows[0].title,'Đại số');
    assert.equal(files.rows[0].pdf,undefined);
    const exported=await admin.call(url+'/posts?export=1&limit=100');
    assert.equal(exported.rows.length,2);
    assert.equal(exported.rows[0].cover,undefined);
    assert.equal((await admin.call(url+'/members?q=first')).total,1);
    const activity=await admin.call('/admin/stats?days=7');
    assert.ok(activity.schools.some((r:School)=>r.name==='Cao đẳng mẫu · Huế'));
    assert.equal((await admin.call(url+'/posts?q=missing')).total,0);
  });
  await t.test('disabling auto during Gemini evaluation prevents publication and a PDF reward', async () => {
    const pdf=await readFile(new URL('../../../docs/moderation/01-dao-ham.pdf',import.meta.url));
    const doc=await models.docs.create({owner:seller.id,type:'digital',status:'pending',pdf,fileFormat:'pdf',title:'Đạo hàm'});
    const path='/admin/screening';
    const cfg=await admin.call(path+'/config');
    await admin.call(path+'/config',{version:cfg.version,settings:{...initial,mode:'auto'}});
    await admin.call(path+'/'+doc.id+'/retry',{});
    let called=false;
    await processNext(async()=>{
      called=true;
      await admin.call(path+'/config',{version:cfg.version+1,settings:initial});
      return {content:0,quality:0,mismatch:0,issues:[],complete:true};
    });
    assert.ok(called);
    assert.equal((await models.docs.findById(doc.id))?.status,'pending');
    assert.equal(await models.points.countDocuments({key:'document:'+doc.id}),0);
    assert.equal((await models.moderationJobs.findById(doc.id))?.auto,false);
  });
  await t.test('cover outages preserve new and revised listings, moderation and duplicate checks', async t => {
    const author = await member('cover-outage');
    const settings = { CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'test-key', CLOUDINARY_API_SECRET: 'test-secret' };
    const previous = { ...process.env };
    Object.assign(process.env, settings);
    t.after(() => {
      for (const key of Object.keys(settings)) {
        if (previous[key] === undefined) delete process.env[key];
        else process.env[key] = previous[key];
      }
    });
    const request = globalThis.fetch;
    let attempts = 0;
    t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
      if (!String(url).startsWith('https://api.cloudinary.com/')) return request(url, options);
      if (++attempts === 1) throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
      return new Response('temporarily unavailable', { status: 503 });
    });
    const warn = t.mock.method(console, 'warn', () => {});
    const canvas = createCanvas(240, 320);
    const input = { type: 'sale', category: 'Sách', title: 'Kinh tế học', subject: 'Kinh tế',
      condition: 'Còn mới', price: 20000, description: '', cover: canvas.toDataURL('image/png') };
    const first = await author.call('/documents', input, 201);
    assert.equal(first.cover, input.cover);
    assert.equal(first.status, 'pending');
    assert.equal((await models.moderationJobs.findById(first.id))?.state, 'queued');
    await author.call('/documents', input, 409);
    assert.equal(attempts, 1);
    await models.docs.updateOne({ _id: first.id }, { status: 'revision' });
    const cover = canvas.toDataURL('image/jpeg');
    const edited = await author.call('/documents/' + first.id, { ...input, cover }, 200, 'PATCH');
    assert.equal(edited.status, 'pending');
    assert.equal((await models.docs.findById(first.id))?.cover, cover);
    assert.deepEqual(warn.mock.calls[0]?.arguments[1], {
      kind: 'image', category: 'connection', reason: 'ECONNRESET', fallback: 'MongoDB',
    });
    assert.equal(warn.mock.calls[1]?.arguments[1].status, 503);
    await author.call('/documents', { ...input, title: 'Đại số', cover: 'data:image/png;base64,AAAA' }, 422);
    assert.equal(await models.docs.countDocuments({ owner: author.id }), 1);
    await models.moderationJobs.deleteOne({ _id: first.id });
  });

  await t.test('reused cover cannot bypass moderation with a different title or price', async () => {
    await models.moderationConfigs.updateOne({_id:'policy'},{settings:{...initial,mode:'auto'}});
    const author = await member('cover-owner');
    const canvas = createCanvas(240,320);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffca28';
    ctx.fillRect(0,0,240,320);
    ctx.fillStyle = '#1c1c1c';
    ctx.fillRect(30,40,170,90);
    ctx.fillRect(45,160,140,20);
    ctx.fillRect(45,200,110,20);
    const data = { type:'sale', category:'Sách', price:25000, title:'Lập trình Java', subject:'Tin học',
      description:'Bài tập có đáp án', condition:'Còn mới', cover:canvas.toDataURL('image/png') };
    const renamed = { ...data, title:'Bài tập thực hành', type:'points', price:20 };
    const good = async () => ({content:0,quality:0,mismatch:0,issues:[],complete:true});
    const first = await author.call('/documents', data, 201);
    assert.ok(!('coverHash' in first));
    await author.call('/documents',renamed,409);
    await processNext(good);
    assert.equal((await models.docs.findById(first.id))?.status,'approved');
    const compressed = await author.call('/documents',{...renamed,title:'Sổ tay lập trình',cover:canvas.toDataURL('image/jpeg',0.8)},201);
    await processNext(good);
    assert.equal((await models.docs.findById(compressed.id))?.status,'pending');
    const held = await models.moderationJobs.findById(compressed.id);
    assert.equal(held?.auto,false);
    assert.equal(held?.result.match,first.id);
    assert.match(held?.result.reasons[0],/gần giống/);
    // Older jobs may already be queued without an upload fingerprint.
    const legacy = await models.docs.create({...renamed, owner:author.id, status:'pending'});
    await admin.call('/admin/screening/'+legacy.id+'/retry',{});
    await processNext(good);
    assert.equal((await models.docs.findById(legacy.id))?.status,'pending');
    const job = await models.moderationJobs.findById(legacy.id);
    assert.equal(job?.auto,false);
    assert.equal(job?.result.match,first.id);
    assert.equal(job?.result.duplicate,100);
    assert.match(job?.result.reasons[0],/ảnh bìa/i);
    await admin.call('/admin/posts/'+legacy.id+'/decision',{decision:'revision',feedback:'Cần ảnh khác'});
    await author.call('/documents/'+legacy.id,renamed,409,'PATCH');
    await author.call('/documents/'+legacy.id,{...renamed,cover:'data:image/png;base64,QkNE'},200,'PATCH');
    await processNext(good);
    assert.equal((await models.docs.findById(legacy.id))?.status,'approved');
    await author.call('/documents',{...renamed,title:'Đổi tên khác'},409);
    await author.call('/documents',{...data,title:'Ảnh bìa mới',cover:'data:image/png;base64,QkNE'},409);
    const fresh = {...data,cover:'data:image/jpeg;base64,YW5vdGhlcg=='};
    const statuses = await Promise.all(['Kỹ thuật số','Mạng máy tính'].map(async title => {
      const response = await fetch(url+'/documents', {method:'POST', body:JSON.stringify({...fresh,title}),
        headers:{Authorization:'Bearer '+author.token,'Content-Type':'application/json'}});
      return response.status;
    }));
    assert.deepEqual(statuses.sort(),[201,409]);
    await processNext(good);
  });
  await t.test('Da Nang reports and account restrictions survive repeat imports and admin decisions', async () => {
    const shelves = danangBooks();
    await models.users.insertMany(shelves.map(row => row.user));
    await models.docs.insertMany(shelves.map(row => row.books[0]));
    const overview = () => admin.call('/admin/overview');
    const before = await overview();
    const counts = await seedDanangAdmin(shelves);
    assert.deepEqual(counts, { restricted: 4, locked: 3, pending: 5, reviewing: 2, resolved: 3 });
    const after = await overview();
    for (const [key, delta] of Object.entries({ restricted: 4, locked: 3, reports: 5, reviewing: 2, high: 3 })) {
      assert.equal(after[key] - before[key], delta, key);
    }
    const report = (await admin.call('/admin/reports?status=pending&priority=high&school=due')).rows
      .find((row: { title: string }) => row.title === shelves[0].books[0].title);
    const detail = await admin.call('/admin/reports/' + report.id);
    assert.ok(detail.reporter && detail.document && detail.description);
    assert.doesNotMatch(detail.description, /mẫu/i);
    const locked = await admin.call('/admin/users?status=locked&q=campus.');
    assert.equal(locked.total, 3);
    const id = locked.rows[0].id;
    await admin.call('/admin/users/' + id + '/status', { status: 'active', reason: 'Đã xác minh' }, 200, 'PATCH');
    await admin.call('/admin/reports/' + report.id + '/decision', { action: 'dismiss', note: 'Đã kiểm tra' });
    assert.ok(Object.values(await seedDanangAdmin(shelves)).every(count => count === 0));
    assert.equal((await admin.call('/admin/users/' + id)).status, 'active');
    assert.equal((await admin.call('/admin/reports/' + report.id)).status, 'resolved');
  });
});
