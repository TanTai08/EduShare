import mongoose from 'mongoose';
import { updateDemoCovers } from '../demo-covers.js';

try {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri || !/^mongodb(?:\+srv)?:\/\/[^/?#]+\/[^/?#]+(?:\?|$)/i.test(uri)) {
    throw new Error('Đặt MONGODB_URI với tên database trong apps/api/.env.');
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000 });
  console.log('Đã bổ sung ảnh bìa cho ' + await updateDemoCovers() + ' bài bán mẫu trong database ' + mongoose.connection.name + '.');
} catch (error) {
  console.error(error instanceof Error && error.message.startsWith('Đặt MONGODB_URI')
    ? error.message
    : 'Không thể cập nhật ảnh bìa. Kiểm tra kết nối MongoDB và quyền ghi vào collection tài liệu.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
