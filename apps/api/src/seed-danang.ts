// Thêm sách theo ngành và dữ liệu quản trị thử nghiệm tại Đà Nẵng.
import { seedDanangAdmin } from './danang-admin.js';
import { accounts } from './demo-accounts.js';
import { demoId } from './demo-fixtures.js';
import { addDemoReviews, cleanDemoComments } from './demo-reviews.js';
import mongoose from 'mongoose';
import { connectDatabase } from './config/database.js';
import { danangBooks } from './danang-books.js';
import { models } from './models.js';
import { hashPassword } from './modules/auth/password.js';

async function seed() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri || !/^mongodb(?:\+srv)?:\/\/[^/?#]+\/[^/?#]+(?:\?|$)/i.test(uri)) {
    throw new Error('Cần đặt MONGODB_URI có tên database trong apps/api/.env.');
  }
  const password = process.env.DEMO_PASSWORD;
  if (password && (password.length < 8 || password.length > 128)) throw new Error('DEMO_PASSWORD cần 8–128 ký tự.');
  await connectDatabase(uri, { strictCatalog: true });
  const shelves = danangBooks();
  let added = 0;
  let replaced = 0;
  const now = new Date();
  for (const { user, books } of shelves) {
    // Keep a rerun from overwriting profile changes, sold books or moderation decisions.
    await models.users.updateOne({ _id: user._id, email: user.email }, { $setOnInsert: {
      ...user, password: password ? await hashPassword(password) : undefined, createdAt: now, updatedAt: now,
    } }, { upsert: true, timestamps: false });
    const result = await models.docs.bulkWrite(books.map(book => ({ updateOne: {
      filter: { _id: book._id, owner: book.owner }, upsert: true, timestamps: false,
      update: { $setOnInsert: { ...book, createdAt: now, updatedAt: now, approvedAt: now, submittedAt: now } },
    } })));
    added += result.upsertedCount;
    // Only the original generated covers carry this flag. Preserve manually replaced covers.
    const upgrades = await models.docs.bulkWrite(books.map(book => ({ updateOne: {
      filter: { _id: book._id, owner: book.owner, subject: book.subject, title: 'Giáo trình ' + book.subject,
        coverIllustration: true, coverSource: { $exists: false } },
      update: { $set: { cover: book.cover, coverSource: book.coverSource, title: book.title },
        $unset: { coverIllustration: 1, coverHash: 1, coverGrid: 1 } },
      timestamps: false,
    } })));
    replaced += upgrades.modifiedCount;
  }
  const addedReviews = await addDemoReviews(shelves.map(row => row.user))
    + await addDemoReviews(accounts.map(account => ({ ...account, _id: demoId(account.email) })));
  const cleaned = await cleanDemoComments();
  const addedAdmin = await seedDanangAdmin(shelves, password);
  console.log('Thêm ' + addedAdmin.restricted + ' tài khoản hạn chế, ' + addedAdmin.locked + ' tài khoản đã khóa và '
    + (addedAdmin.pending + addedAdmin.reviewing + addedAdmin.resolved) + ' báo cáo vi phạm.');
  console.log('Thêm ' + addedReviews + ' đánh giá. Đã bỏ nhãn ở ' + cleaned + ' nhận xét và bình luận.');
  console.log('Đà Nẵng · Thêm ' + added + ' sách cho ' + shelves.length + ' ngành. Đã thay ' + replaced + ' bìa cũ.');
}

try {
  await seed();
} catch (error) {
  console.error(error instanceof Error && error.name === 'Error' ? error.message : 'Không thể thêm sách. Kiểm tra kết nối và dữ liệu đã có.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
