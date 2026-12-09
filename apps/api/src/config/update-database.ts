import mongoose from 'mongoose';
import { connectDatabase } from './database.js';

async function updateDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error('Đặt MONGODB_URI trong apps/api/.env trước khi cập nhật MongoDB.');
  if (!/^mongodb(?:\+srv)?:\/\/[^/?#]+\/[^/?#]+(?:\?|$)/i.test(uri)) {
    throw new Error('MONGODB_URI phải chỉ định tên database sau hostname và trước tham số kết nối.');
  }

  await connectDatabase(uri, { strictCatalog: true });
  console.log('Đã cập nhật collection, chỉ mục và danh mục trường cho MongoDB: ' + mongoose.connection.name);
}

try {
  await updateDatabase();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Không thể cập nhật MongoDB.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
