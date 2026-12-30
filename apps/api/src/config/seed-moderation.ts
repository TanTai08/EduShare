// Tạo dữ liệu kiểm thử cho quy trình kiểm duyệt tài liệu.
import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { models } from '../models.js';
import { config, enqueue } from '../modules/moderation/queue.js';
import { parsePdf } from '../modules/moderation/analysis.js';
import { pdfListingCategory } from '../../../../packages/contracts/index.js';

const samples = [
  ['01-dao-ham', 'Đạo hàm của hàm bậc hai', 'Giải tích'],
  ['01-dao-ham', 'Bài tập tiếp tuyến', 'Giải tích'],
  ['03-lap-trang', 'Tìm kiếm nhị phân', 'Thuật toán'],
  ['04-trang-trang', 'Mô hình dữ liệu quan hệ', 'Cơ sở dữ liệu'],
  ['05-sai-mon', 'Lập trình hướng đối tượng Java', 'Lập trình Java'],
];
if (!process.env.MONGODB_URI) throw Error('Thiếu MONGODB_URI');
await mongoose.connect(process.env.MONGODB_URI);
try {
  if ((await config()).settings.mode !== 'manual') throw Error('Bật quét AI và tắt tự động duyệt trong Cấu hình AI trước khi thêm bài mẫu.');
  const owner = await models.users.findOne({ email: 'demo.danang@edushare.example', role: 'student' });
  if (!owner) throw Error('Chỉ chạy trên dữ liệu demo có sinh viên demo.danang@edushare.example.');
  const fixtures: {pdf:Buffer;title:string;subject:string;pdfPageCount:number}[] = [];
  for (const [file,title,subject] of samples) {
    const pdf = await readFile(new URL('../../../../docs/moderation/'+file+'.pdf',import.meta.url));
    const stats = await parsePdf(pdf);
    fixtures.push({pdf,title,subject,pdfPageCount:stats.valid+stats.repeated.length+stats.sparse.length});
  }
  const added = await mongoose.connection.transaction(async session => {
    let count = 0;
    for (const [i,item] of fixtures.entries()) {
      const fileName = 'edushare-risk-demo-v1-'+(i+1)+'.pdf';
      if (await models.docs.exists({owner:owner.id,fileName}).session(session)) continue;
      const [doc] = await models.docs.create([{
        ...item, fileName, owner:owner.id, fileFormat:'pdf', type:'digital', category:pdfListingCategory,
        title:'[Demo '+(i+1)+'] '+item.title, description:'Học liệu thực hành môn '+item.subject,
        status:'pending', submittedAt:new Date(), downloadCount:0, price:0,
      }],{session});
      await enqueue(doc,session,true);
      count++;
    }
    return count;
  });
  console.log('Số bài mẫu mới trong hàng đợi quét:',added);
} finally {
  await mongoose.disconnect();
}
