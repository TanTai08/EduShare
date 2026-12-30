// Kiểm tra luồng kiểm duyệt với dịch vụ AI thực tế.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { pdfListingCategory } from '../../../packages/contracts/index.js';
import { connectDatabase } from '../src/config/database.js';
import { models } from '../src/models.js';
import { gemini } from '../src/modules/ai/gemini.js';
import { screeningMetrics } from '../src/modules/moderation/metrics.js';
import { config, enqueue, initial } from '../src/modules/moderation/queue.js';
import { processNext } from '../src/modules/moderation/worker.js';

const port = process.env.EDUSHARE_TEST_MONGO_PORT;
assert.ok(port && /^\d{1,5}$/.test(port), 'Cần cổng MongoDB replica set thử nghiệm trên localhost.');
assert.ok(process.env.GEMINI_API_KEY?.trim(), 'Cần GEMINI_API_KEY.');
const db = 'test_phase6_' + randomUUID().replaceAll('-', '');
try {
  await connectDatabase('mongodb://127.0.0.1:' + port + '/' + db);
  await config();
  await models.moderationConfigs.updateOne({ _id:'policy' }, { settings:{ ...initial, mode:'auto' } });
  const owner = await models.users.create({ name:'Test', email:'test@example.org', points:0 });
  const pdf = await readFile(new URL('../../../docs/moderation/01-dao-ham.pdf', import.meta.url));
  let calls = 0;
  for (const [index,title] of ['Đạo hàm của hàm bậc hai','Bài tập tiếp tuyến'].entries()) {
    const doc = await models.docs.create({
      owner:owner.id, title, subject:'Giải tích', description:'Học liệu thực hành môn Giải tích',
      type:'digital', category:pdfListingCategory, fileFormat:'pdf', fileName:'lab.pdf', pdf, status:'pending',
    });
    await mongoose.connection.transaction(async session => enqueue(doc,session));
    await processNext(async (...args) => {
      calls++;
      // Do not request a second AI summary in the background after approval.
      try { return await gemini(...args); } finally { delete process.env.GEMINI_API_KEY; }
    });
    const job = await models.moderationJobs.findById(doc.id);
    const reward = await models.points.find({ key:'document:'+doc.id });
    console.log(title, job?.result?.score, job?.result?.reasons, 'EduPoints', reward[0]?.amount ?? 0);
    if (job?.result?.error) {
      assert.equal(reward.length,0);
      assert.equal((await models.docs.findById(doc.id))?.status,'pending');
      assert.fail('Chưa thể xác minh tự duyệt do lỗi phân tích.');
    }
    assert.equal(job?.auto,index===0);
    assert.equal((await models.docs.findById(doc.id))?.status,index===0?'approved':'pending');
    assert.equal(reward.length,index===0?1:0);
    if (index) assert.equal(job?.priority,3);
  }
  assert.equal(calls,1);
  const report = await screeningMetrics({days:7});
  console.log(report.daily);
  assert.equal(report.daily.reduce((n:number,d:{auto:number})=>n+d.auto,0),1);
} finally {
  if (mongoose.connection.name===db) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
