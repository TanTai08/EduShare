import { randomBytes, scryptSync } from 'node:crypto';
import mongoose, { type Types } from 'mongoose';
import { formatAppointment } from '../../../packages/contracts/appointment.js';
import { connectDatabase } from './config/database.js';
import { startupError } from './config/startup-error.js';
import { demoId, samplePdf } from './demo-fixtures.js';
import { models } from './models.js';
import { listMajors } from './modules/academic/catalog.js';

const accountCount = 100;
const regionSize = 50;
const regions = [
  { name: 'Đà Nẵng', schools: ['vku', 'dut'], location: 'Thư viện trường tại Đà Nẵng' },
  { name: 'Huế', schools: ['husc', 'hueedu'], location: 'Thư viện trường tại Huế' },
];
const surnames = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Võ', 'Bùi', 'Đặng', 'Đỗ', 'Ngô'];
const names = ['Minh Anh', 'Lan Phương', 'Bảo Nam', 'Hoàng Linh', 'Gia Huy', 'Thảo Vy', 'Nhật Quang', 'Thanh Hà', 'Minh Khoa', 'Ngọc Trâm'];
const subjects = ['Cấu trúc dữ liệu', 'Mạng máy tính', 'Cơ sở dữ liệu', 'Xác suất thống kê', 'Toán rời rạc',
  'Lập trình Python', 'Hệ điều hành', 'Lập trình Java', 'An toàn thông tin', 'Thiết kế giao diện'];
const topics = ['homework', 'books', 'pdf', 'courses'] as const;
const reactions = ['like', 'helpful', 'thanks', 'insightful'] as const;
const id = (key: string, index: number) => demoId(key + ':' + index, 'edushare-community-demo:v1:');
const label = (index: number) => String(index + 1).padStart(3, '0');
const email = (index: number) => 'demo100.' + label(index) + '@edushare.example';
const documentKinds = ['sale', 'digital', 'points', 'sale'] as const;
const priceOf = (index: number) => [25000, 0, 15, 30000][index % documentKinds.length];

function pointHistory(index: number, stamp: Date) {
  const user = String(id('user', index));
  const seller = index - index % 2;
  const deal = String(id('deal', seller));
  const history = [{ key: 'demo100:initial:' + user, amount: 50, reason: 'Điểm khởi tạo tài khoản mẫu' }];
  if (documentKinds[seller % 4] === 'points') {
    history.push(index === seller
      ? { key: 'payment:' + deal, amount: priceOf(seller), reason: 'Điểm đổi sách mẫu' }
      : { key: 'hold:' + deal, amount: -priceOf(seller), reason: 'Giữ điểm nhận bản in mẫu' });
  }
  history.push(index === seller
    ? { key: 'reward:seller:' + deal, amount: 5, reason: 'Giao nhận mẫu hoàn tất' }
    : { key: 'reward:buyer:' + deal, amount: 2, reason: 'Giao nhận mẫu hoàn tất' });
  return history.map(entry => ({ ...entry, user, createdAt: stamp, updatedAt: stamp }));
}

function upserts<T extends { _id: Types.ObjectId }>(rows: T[]) {
  return rows.map(({ _id, ...fields }) => ({
    updateOne: { filter: { _id }, update: { $setOnInsert: fields }, upsert: true, timestamps: false as const },
  }));
}

async function seed(password: string) {
  const now = Date.now();
  const learners = Array.from({ length: accountCount }, (_, index) => {
    const region = regions[Math.floor(index / regionSize)];
    const schoolId = region.schools[Math.floor(index / 2) % region.schools.length];
    const majors = listMajors(schoolId).filter(major => major.id.length <= 120);
    const majorId = majors.length ? majors[index % majors.length].id : undefined;
    const createdAt = new Date(now - (accountCount - index) * 86_400_000);
    return { index, region, schoolId, majorId, prefix: label(index), subject: subjects[(Math.floor(index / 4) + index % 4) % subjects.length],
      user: String(id('user', index)), doc: String(id('document', index)), createdAt, updatedAt: createdAt };
  });
  const ledger = learners.flatMap(item => pointHistory(item.index, item.createdAt));
  const existing = await models.users.find({ _id: { $in: learners.map(item => item.user) } }).select('_id').lean();
  const existingIds = new Set(existing.map(item => String(item._id)));
  const newUsers = learners.filter(item => !existingIds.has(item.user)).map(item => {
    const salt = randomBytes(16).toString('hex');
    return {
      _id: id('user', item.index), email: email(item.index), region: item.region.name, schoolId: item.schoolId, majorId: item.majorId,
      name: surnames[Math.floor(item.index / 10)] + ' ' + names[item.index % 10] + ' (Mẫu)',
      role: 'student', status: 'active', saved: [],
      password: salt + ':' + scryptSync(password, salt, 64).toString('hex'),
      points: pointHistory(item.index, item.createdAt).reduce((total, entry) => total + entry.amount, 0),
      createdAt: item.createdAt, updatedAt: item.updatedAt,
    };
  });

  const documents = learners.map(item => {
    const type = documentKinds[item.index % 4];
    const category = type === 'digital' ? 'Đề cương PDF' : type === 'points' ? 'Slide bản in' : 'Giáo trình';
    const file = type === 'digital' ? { fileName: 'de-cuong-mau-' + item.prefix + '.pdf', pdf: samplePdf(item.subject) } :
      { condition: 'Bản in mẫu, còn sạch, không ghi chú' };
    return {
      _id: id('document', item.index), title: '[Mẫu] ' + category + ' ' + item.subject + ' · ' + item.prefix,
      owner: item.user, subject: item.subject, category, type, price: priceOf(item.index), ...file,
      description: type === 'digital' ? 'Đề cương PDF minh họa để đọc thử và làm quen với Study Copilot.' :
        'Bài mẫu giao nhận tại ' + item.region.name + '. Dùng để thử quy trình đặt hẹn và xác nhận QR.',
      status: 'approved', approvedAt: item.createdAt, submittedAt: item.createdAt, createdAt: item.createdAt, updatedAt: item.updatedAt,
    };
  });
  const deals = learners.filter(item => item.index % 2 === 0).map(seller => {
    const buyer = learners[seller.index + 1];
    const qrVerifiedAt = new Date(seller.createdAt.getTime() + 86_400_000);
    const vietnamDate = new Date(qrVerifiedAt.getTime() + 7 * 3_600_000);
    return {
      _id: id('deal', seller.index), doc: seller.doc, buyer: buyer.user, seller: seller.user,
      type: documentKinds[seller.index % 4], price: priceOf(seller.index), status: 'completed',
      location: '[Mẫu] ' + seller.region.location,
      time: formatAppointment({ year: vietnamDate.getUTCFullYear(), month: vietnamDate.getUTCMonth() + 1,
        day: vietnamDate.getUTCDate(), hour: vietnamDate.getUTCHours(), minute: vietnamDate.getUTCMinutes() }),
      confirmations: [seller.user, buyer.user], qrRequired: true, qrVerifiedAt, createdAt: seller.createdAt, updatedAt: qrVerifiedAt,
    };
  });
  const reviews = deals.flatMap((deal, index) => [
    { _id: id('review-buyer', index), from: deal.buyer, to: deal.seller, rating: [5, 4, 5, 3, 4][index % 5],
      text: '[Mẫu] Tài liệu đúng mô tả và nhận được tại điểm hẹn.' },
    { _id: id('review-seller', index), from: deal.seller, to: deal.buyer, rating: [4, 5, 4, 5, 3][index % 5],
      text: '[Mẫu] Trao đổi rõ ràng, xác nhận nhận sách qua QR.' },
  ].map(review => ({ ...review, deal: String(deal._id), createdAt: deal.updatedAt, updatedAt: deal.updatedAt })));
  const messages = deals.map((deal, index) => ({
    _id: id('message', index), from: deal.buyer, to: deal.seller, doc: deal.doc,
    text: '[Mẫu] Mình xác nhận lịch nhận tài liệu ở thư viện nhé.', createdAt: deal.createdAt, updatedAt: deal.createdAt,
  }));
  const posts = learners.map(item => {
    const question = [
      'Có ai giải thích giúp dạng bài tập môn ' + item.subject + ' không?',
      'Mình muốn tìm bản in môn ' + item.subject + ' để ôn thi. Bạn nào có thể trao đổi?',
      'Mình đang tổng hợp đề cương ' + item.subject + '. Mọi người có tài liệu hay để gợi ý không?',
      'Các bạn ôn môn ' + item.subject + ' theo thứ tự chương nào?',
    ][item.index % topics.length];
    return {
      _id: id('post', item.index), author: item.user, topic: topics[item.index % topics.length],
      region: item.region.name, scope: (Math.floor(item.index / 4) + item.index % 2) % 2 ? 'national' : 'local',
      body: '[Mẫu] ' + question, anonymous: item.index % 10 === 0, createdAt: item.createdAt, updatedAt: item.updatedAt,
    };
  });
  const interactions = learners.map(item => {
    const base = Math.floor(item.index / regionSize) * regionSize;
    const peer = learners[base + (item.index - base + 1) % regionSize];
    const post = String(id('post', item.index));
    const parent = id('comment', item.index);
    const createdAt = new Date(item.createdAt.getTime() + 60_000);
    const replyAt = new Date(createdAt.getTime() + 60_000);
    const attachment = item.index % topics.length === 2 ? learners[item.index - 1].doc : undefined;
    return {
      comments: [
        { _id: parent, post, author: peer.user, doc: attachment,
          body: '[Mẫu] Mình ôn theo đề cương trước, sau đó làm lại bài tập trên lớp.', createdAt, updatedAt: createdAt },
        { _id: id('reply', item.index), post, author: item.user, parent: String(parent),
          body: '[Mẫu] Cảm ơn bạn, mình sẽ thử cách đó.', createdAt: replyAt, updatedAt: replyAt },
      ],
      vote: { post, user: peer.user, kind: reactions[item.index % reactions.length] },
    };
  });
  const comments = interactions.flatMap(item => item.comments);
  const votes = interactions.map(item => item.vote);

  await mongoose.connection.transaction(async session => {
    if (newUsers.length) await models.users.bulkWrite(upserts(newUsers), { session });
    await models.docs.bulkWrite(upserts(documents), { session });
    await models.deals.bulkWrite(upserts(deals), { session });
    await models.reviews.bulkWrite(upserts(reviews), { session });
    await models.messages.bulkWrite(upserts(messages), { session });
    await models.communityPosts.bulkWrite(upserts(posts), { session });
    await models.communityComments.bulkWrite(upserts(comments), { session });
    await models.communityReactions.bulkWrite(votes.map(vote => ({
      updateOne: { filter: { post: vote.post, user: vote.user }, update: { $setOnInsert: vote }, upsert: true },
    })), { session });
    await models.points.bulkWrite(ledger.map(({ key, ...entry }) => ({
      updateOne: { filter: { key }, update: { $setOnInsert: entry }, upsert: true, timestamps: false },
    })), { session });
  });

  console.log('Đã tạo bộ dữ liệu cộng đồng mẫu trong database ' + mongoose.connection.name + '.');
  console.table({ users: learners.length, documents: documents.length, completedDeals: deals.length, reviews: reviews.length,
    messages: messages.length, communityPosts: posts.length, comments: comments.length, reactions: votes.length });
  console.log('Đăng nhập bằng ' + email(0) + ' đến ' + email(accountCount - 1) + ' và DEMO_PASSWORD tại lần seed đầu tiên.');
}

const uri = process.env.MONGODB_URI?.trim();
const password = process.env.DEMO_PASSWORD || '';
try {
  if (!uri || !/^mongodb(?:\+srv)?:\/\/[^/?#]+\/[^/?#]+(?:\?|$)/i.test(uri)) {
    throw new Error('Đặt MONGODB_URI với tên database trong apps/api/.env.');
  }
  if (password.length < 8 || password.length > 128) {
    throw new Error('Đặt DEMO_PASSWORD từ 8 đến 128 ký tự trong apps/api/.env.');
  }
  await connectDatabase(uri, { strictCatalog: true });
  try {
    await seed(password);
  } catch (error) {
    throw new Error(startupError('catalog-seed', error).replace('Ghi danh mục trường và ngành vào MongoDB', 'Ghi dữ liệu cộng đồng mẫu'));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Không thể ghi dữ liệu mẫu.');
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
