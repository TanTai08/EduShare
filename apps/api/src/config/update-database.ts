// Cập nhật cơ sở dữ liệu và danh mục học thuật theo cấu hình hiện tại.
import mongoose from 'mongoose';
import { parseArgs } from 'node:util';
import { connectDatabase } from './database.js';
import { updateDemoCovers } from '../demo-covers.js';
import { communityDemoId, communityDemoNumber, communityDemoRegions } from '../demo-fixtures.js';
import { models } from '../models.js';
import { updatePdfCovers } from '../modules/documents/pdf-cover.js';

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

async function updateDemoNames() {
  const ids = communityDemoRegions.flatMap(region => Array.from({ length: region.size },
    (_, offset) => communityDemoId('user', region.start + offset)));
  const suffix = /\s+\(Mẫu\)$/u;
  const users = await models.users.find({ _id: { $in: ids }, name: suffix }).select('name').lean();
  const changes = users.flatMap(({ _id, name }) => {
    const cleanName = name?.replace(suffix, '').trimEnd();
    if (!cleanName) return [];
    return [{ updateOne: { filter: { _id, name }, update: { $set: { name: cleanName } }, timestamps: false as const } }];
  });
  if (!changes.length) return 0;
  return (await models.users.bulkWrite(changes)).modifiedCount;
}

async function updateDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('Đặt MONGODB_URI trong apps/api/.env trước khi cập nhật MongoDB.');
  if (!/^mongodb(?:\+srv)?:\/\/[^/?#]+\/[^/?#]+(?:\?|$)/i.test(uri)) {
    throw new Error('MONGODB_URI phải chỉ định tên database sau hostname và trước tham số kết nối.');
  }

  const { values } = parseArgs({
    options: { 'pdf-covers-only': { type: 'boolean' }, 'source-docx': { type: 'boolean' } },
  });
  if (values['source-docx'] && !values['pdf-covers-only']) {
    throw new Error('Dùng --source-docx cùng --pdf-covers-only.');
  }
  if (values['pdf-covers-only']) {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
    const { updated, skipped } = await updatePdfCovers(values['source-docx'] ? 'docx' : undefined);
    console.log('Đã bổ sung ảnh bìa cho ' + updated + ' PDF, bỏ qua ' + skipped + ' tệp chưa tạo được bìa.');
    return;
  }

  await connectDatabase(uri, { strictCatalog: true });
  console.log('Đã cập nhật collection, chỉ mục và danh mục trường cho MongoDB: ' + mongoose.connection.name);
  console.log('Đã làm sạch tiêu đề của ' + await updateDemoTitles() + ' bài học liệu mẫu.');
  console.log('Đã bỏ hậu tố (Mẫu) khỏi tên của ' + await updateDemoNames() + ' tài khoản demo.');
  const { updated, created } = await updateDemoCovers();
  console.log('Đã bổ sung ảnh cho ' + updated + ' bài mẫu và tạo ' + created + ' bài đổi điểm mẫu.');
  const pdf = await updatePdfCovers();
  console.log('Đã bổ sung ảnh bìa cho ' + pdf.updated + ' PDF, bỏ qua ' + pdf.skipped + ' tệp chưa tạo được bìa.');
}

try {
  await updateDatabase();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Không thể cập nhật MongoDB.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
