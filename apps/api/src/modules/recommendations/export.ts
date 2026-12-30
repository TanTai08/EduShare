// Xuất dữ liệu gợi ý và tương tác để đánh giá thuật toán xếp hạng.
import { writeFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { models } from '../../models.js';
import { baseline } from './rank.js';

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('Thiếu MONGODB_URI trong apps/api/.env.');
try {
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  // Wait for the entire click window. Export only feature values and binary labels.
  const samples = await models.suggestions.find({ createdAt: { $lt: new Date(Date.now() - 3600000) },
    'clicked.0': { $exists: true }, 'rows.4': { $exists: true } })
    .select('rows clicked createdAt').sort({ createdAt: -1 }).limit(20000).lean();
  const batches = samples.reverse().map(s => ({
    time: +s.createdAt,
    rows: s.rows.map(r => ({ x: r.x, y: Number(!!r.doc && s.clicked.includes(r.doc)) })),
  }));
  await writeFile('ml/samples.json', JSON.stringify({ version: 1, baseline, batches }), { mode: 0o600 });
  console.log('Số danh sách đủ điều kiện huấn luyện:', batches.length);
} finally {
  await mongoose.disconnect();
}
