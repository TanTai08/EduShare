// Tạo báo cáo vi phạm và tài khoản hạn chế, đã khóa để thử trang quản trị.
import type { danangBooks } from './danang-books.js';
import { demoId } from './demo-fixtures.js';
import { models } from './models.js';
import { hashPassword } from './modules/auth/password.js';

const students = [
  ['dut', 'Lê Minh Triết', 'restricted'],
  ['duytan', 'Trần Phương Uyên', 'restricted'],
  ['due', 'Ngô Quang Phúc', 'restricted'],
  ['ufl', 'Đinh Thanh Hằng', 'restricted'],
  ['vku', 'Võ Tuấn Kiệt', 'locked'],
  ['dau', 'Huỳnh Hải Yến', 'locked'],
  ['donga', 'Nguyễn Quốc Dũng', 'locked'],
] as const;

// School of the reporter, school of the listing owner, state, age in hours, reason, details, decision.
const cases = [
  ['due', 'duytan', 'pending', 1, 'Nghi ngờ lừa đảo', 'Người đăng yêu cầu chuyển trước toàn bộ tiền sách rồi mới cho xem sách tại điểm hẹn.'],
  ['dut', 'donga', 'pending', 3, 'Sai thông tin tài liệu', 'Mình cần cả hai tập Luật dân sự nhưng ảnh bìa chỉ có tập 1. Nhờ kiểm tra lại số tập được bán.'],
  ['vku', 'due', 'pending', 5, 'Vi phạm bản quyền', 'Người bán đề nghị gửi bản quét toàn bộ giáo trình kế toán qua email thay vì giao sách in.'],
  ['dau', 'vku', 'pending', 9, 'Giá không thống nhất', 'Giá trên bài đăng là 35.000 đồng nhưng khi hẹn nhận mình được báo giá 60.000 đồng.'],
  ['duytan', 'dut', 'pending', 18, 'Tình trạng sách không đúng mô tả', 'Khi xem sách mình thấy thiếu một số trang ở chương truyền động, trong khi bài đăng ghi còn đủ trang.'],
  ['ufl', 'dau', 'reviewing', 26, 'Nghi ngờ lừa đảo', 'Người đăng gửi đường dẫn bên ngoài yêu cầu nhập thông tin ngân hàng để giữ sách.'],
  ['smp', 'ufl', 'reviewing', 32, 'Thiếu học liệu đi kèm', 'Bìa có ghi kèm đĩa nghe, nhưng người đăng cho biết chỉ giao sách. Mong bổ sung thông tin này.'],
  ['ydn', 'smp', 'resolved', 42, 'Ảnh bìa không khớp', 'Mình thấy tên atlas khác với tên môn học và muốn kiểm tra lại phiên bản.', 'Đã đối chiếu tên sách và bìa. Đây là atlas dùng cho môn Giải phẫu người.'],
  ['donga', 'fpt-danang', 'resolved', 68, 'Bài đăng trùng lặp', 'Mình thấy hai bài cùng tên giáo trình C++ trong kết quả tìm kiếm.', 'Hai cuốn do hai người khác nhau đăng. Giữ lại bài viết.'],
  ['fpt-danang', 'ydn', 'resolved', 96, 'Sai ngôn ngữ tài liệu', 'Tên môn học bằng tiếng Việt nhưng sách điều dưỡng là bản tiếng Anh.', 'Tiêu đề và ảnh bìa đều ghi đúng tên sách tiếng Anh.'],
] as const;

export async function seedDanangAdmin(shelves: ReturnType<typeof danangBooks>, password?: string) {
  function shelf(school: string) {
    const row = shelves.find(item => item.user.schoolId === school);
    if (!row) throw new Error('Thiếu dữ liệu trường ' + school);
    return row;
  }
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * 3600000);
  const counts = { restricted: 0, locked: 0, pending: 0, reviewing: 0, resolved: 0 };
  for (const [schoolId, name, status] of students) {
    const { majorId, region } = shelf(schoolId).user;
    const email = 'campus.' + schoolId + '@edushare.example';
    const result = await models.users.updateOne({ _id: demoId(email), email }, {
      $setOnInsert: { name, email, schoolId, majorId, region, status, role: 'student', points: 0,
        password: password ? await hashPassword(password) : undefined, createdAt: ago(240), updatedAt: ago(24) },
    }, { upsert: true, timestamps: false });
    counts[status] += result.upsertedCount;
  }

  for (const [from, to, status, hours, reason, description, note] of cases) {
    const reporter = shelf(from).user;
    const book = shelf(to).books[0];
    const doc = String(book._id);
    if (!await models.docs.exists({ _id: doc, owner: book.owner, title: book.title, status: 'approved' })) continue;
    const createdAt = ago(hours);
    const resolvedAt = status === 'resolved' ? ago(hours - 6) : undefined;
    // Never reopen reports or reverse a moderator's decision on subsequent runs.
    const result = await models.reports.updateOne({ _id: demoId('report:danang:' + to) }, {
      $setOnInsert: { user: String(reporter._id), doc, status, reason, description, createdAt,
        updatedAt: resolvedAt ?? (status === 'reviewing' ? ago(hours - 2) : createdAt),
        ...(resolvedAt && { resolvedAt, resolution: 'dismiss', note }) },
    }, { upsert: true, timestamps: false });
    counts[status] += result.upsertedCount;
  }
  return counts;
}
