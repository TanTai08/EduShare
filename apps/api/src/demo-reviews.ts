// Bổ sung đánh giá giao dịch và chuẩn hóa bình luận thử nghiệm.
import { communityDemoId, communityDemoRegions, demoId } from './demo-fixtures.js';
import { models } from './models.js';

const comments = [
  'Bạn trả lời nhanh và giải thích rõ tình trạng sách.',
  'Ảnh bìa rõ, dễ đối chiếu với giáo trình trên lớp.',
  'Bạn tư vấn rất kỹ về nội dung từng chương.',
  'Trao đổi thuận tiện, thông tin tài liệu đầy đủ.',
  'Cảm ơn bạn đã giúp mình tìm đúng phiên bản cần học.',
  'Mô tả sách khá chi tiết, bạn phản hồi nhiệt tình.',
  'Bạn giải đáp đầy đủ những phần mình còn thắc mắc.',
  'Thông tin môn học rõ ràng, dễ tìm đúng tài liệu.',
  'Bạn hỗ trợ mình kiểm tra cả mục lục trước khi chọn sách.',
  'Bạn thân thiện và hẹn giờ rất linh hoạt.',
];

// A fixed ring gives each fixture author one standalone review. No deals or QR claims.
export async function addDemoReviews(accounts: { email: string; _id: unknown }[]) {
  const users = await models.users.find({ _id: { $in: accounts.map(a => a._id) }, role: 'student' }).select('email');
  const present = new Map(users.map(user => [user.id, user.email]));
  const ids = accounts.map(a => String(a._id));
  const rated = new Set(await models.reviews.distinct('to', { to: { $in: ids } }));
  const rows = accounts.flatMap((account, index) => {
    const next = (index + 1) % accounts.length;
    const to = ids[index], from = ids[next];
    if (rated.has(to) || from === to || present.get(to) !== account.email || present.get(from) !== accounts[next].email) return [];
    return [{ updateOne: {
      filter: { _id: demoId('profile-review:' + to) },
      update: { $setOnInsert: { from, to, rating: index % 3 === 1 ? 4 : 5, text: comments[index % comments.length] } },
      upsert: true,
    } }];
  });
  return rows.length ? (await models.reviews.bulkWrite(rows)).upsertedCount : 0;
}

export async function cleanDemoComments() {
  const count = communityDemoRegions.reduce((total, region) => total + region.size, 0);
  const ids = (kinds: string[]) => kinds.flatMap(kind => Array.from({ length: count }, (_, i) => communityDemoId(kind, i)));
  const prefix = /^(?:\s*\[\s*mẫu\s*\]\s*)+/iu;
  const reviews = await models.reviews.find({ _id: { $in: ids(['review-buyer', 'review-seller']) }, text: prefix }).select('text');
  const comments = await models.communityComments.find({ _id: { $in: ids(['comment', 'reply']) }, body: prefix }).select('body');
  if (reviews.length) await models.reviews.bulkWrite(reviews.map(({ _id, text }) => ({ updateOne: {
    filter: { _id, text }, update: { $set: { text: text!.replace(prefix, '') } }, timestamps: false,
  } })));
  if (comments.length) await models.communityComments.bulkWrite(comments.map(({ _id, body }) => ({ updateOne: {
    filter: { _id, body }, update: { $set: { body: body!.replace(prefix, '') } }, timestamps: false,
  } })));
  return reviews.length + comments.length;
}
