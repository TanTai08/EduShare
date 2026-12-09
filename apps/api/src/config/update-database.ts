import mongoose from 'mongoose';
import { connectDatabase } from './database.js';
import { communityDemoId, communityDemoNumber, communityDemoRegions } from '../demo-fixtures.js';
import { models } from '../models.js';

async function updateDemoTitles() {
  const numbersById = new Map(communityDemoRegions.flatMap(region => Array.from({ length: region.size }, (_, offset) => {
    const index = region.start + offset;
    return [String(communityDemoId('document', index)), communityDemoNumber(index)] as const;
  })));
  const listings = await models.docs.find({ _id: { $in: [...numbersById.keys()] } }).select('title subject category').lean();
  const changes = listings.flatMap(({ _id, title, subject, category }) => {
    if (!subject || !category) return [];
    const cleanTitle = category + ' ' + subject;
    if (title !== '[Mẫu] ' + cleanTitle + ' · ' + numbersById.get(String(_id))) return [];
    return [{ updateOne: { filter: { _id, title }, update: { $set: { title: cleanTitle } }, timestamps: false as const } }];
  });
  if (!changes.length) return 0;
  return (await models.docs.bulkWrite(changes)).modifiedCount;
}

async function updateDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('Đặt MONGODB_URI trong apps/api/.env trước khi cập nhật MongoDB.');
  if (!/^mongodb(?:\+srv)?:\/\/[^/?#]+\/[^/?#]+(?:\?|$)/i.test(uri)) {
    throw new Error('MONGODB_URI phải chỉ định tên database sau hostname và trước tham số kết nối.');
  }

  await connectDatabase(uri, { strictCatalog: true });
  console.log('Đã cập nhật collection, chỉ mục và danh mục trường cho MongoDB: ' + mongoose.connection.name);
  console.log('Đã làm sạch tiêu đề của ' + await updateDemoTitles() + ' bài học liệu mẫu.');
}

try {
  await updateDatabase();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Không thể cập nhật MongoDB.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
