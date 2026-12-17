import { createCanvas } from '@napi-rs/canvas';
import { demoId } from './demo-fixtures.js';
import { findSchool, listMajors } from './modules/academic/catalog.js';

export const shelves = [
  ['duytan', 'quan-tri-khach-san', 'Trần Ngọc Hân', '#145952', [
    'Quản trị khách sạn', 'Nghiệp vụ lễ tân', 'Quản trị buồng phòng', 'Quản trị doanh thu khách sạn']],
  ['donga', 'luat', 'Lê Đức Hải', '#7A2438', [
    'Luật dân sự Việt Nam', 'Luật hình sự Việt Nam', 'Luật hiến pháp', 'Luật tố tụng dân sự']],
  ['due', 'ke-toan', 'Nguyễn Thảo Nhi', '#1F457D', [
    'Nguyên lý kế toán', 'Kế toán tài chính', 'Kế toán quản trị', 'Kiểm toán căn bản']],
  ['vku', 'marketing', 'Phạm Minh Khang', '#A53424', [
    'Marketing căn bản', 'Marketing dịch vụ', 'Nghiên cứu marketing', 'Marketing thương hiệu']],
  ['dut', 'ky-thuat-co-khi', 'Đỗ Quang Huy', '#305361', [
    'Chi tiết máy', 'Công nghệ chế tạo máy', 'Vẽ kỹ thuật cơ khí', 'Vật liệu cơ khí']],
  ['dau', 'kien-truc', 'Võ Mai Chi', '#804520', [
    'Nguyên lý thiết kế kiến trúc', 'Lịch sử kiến trúc', 'Cấu tạo kiến trúc', 'Kiến trúc cảnh quan']],
  ['ufl', 'ngon-ngu-anh', 'Hồ Khánh Linh', '#5B3C80', [
    'Ngữ âm tiếng Anh', 'Ngữ pháp tiếng Anh', 'Biên dịch tiếng Anh', 'Tiếng Anh học thuật']],
  ['smp', 'y-khoa', 'Bùi Nhật Minh', '#155474', [
    'Giải phẫu người', 'Sinh lý học', 'Bệnh học nội khoa', 'Dược lý học']],
  ['fpt-danang', 'cong-nghe-thong-tin', 'Trần Gia Bảo', '#292F6D', [
    'Lập trình hướng đối tượng', 'Thiết kế web', 'Trí tuệ nhân tạo', 'An ninh mạng']],
  ['ydn', 'dieu-duong', 'Nguyễn Hà My', '#604058', [
    'Điều dưỡng cơ bản', 'Điều dưỡng nhi khoa', 'Điều dưỡng cộng đồng', 'Điều dưỡng ngoại khoa']],
] as const;

function cover(subject: string, major: string, color: string, index: number) {
  const canvas = createCanvas(360, 480);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 360, 480);
  ctx.fillStyle = '#FFDA83';
  ctx.font = 'bold 16px "Noto Sans", Arial, sans-serif';
  ctx.fillText('GIÁO TRÌNH     /     0' + (index + 1), 26, 45);
  ctx.fillRect(26, 61, 306, 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 35px "Noto Sans", Arial, sans-serif';
  let line = '', y = 122;
  for (const word of subject.split(' ')) {
    if (ctx.measureText(line + word).width > 306) {
      ctx.fillText(line.trim(), 26, y);
      line = '';
      y += 46;
    }
    line += word + ' ';
  }
  ctx.fillText(line.trim(), 26, y);
  ctx.strokeStyle = '#FFDA83';
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.ellipse(70 + i * 22, 341, 42, 68, index * 0.7 + i * 0.08, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.font = '18px "Noto Sans", Arial, sans-serif';
  ctx.fillText(major, 26, 453, 306);
  return 'data:image/jpeg;base64,' + canvas.toBuffer('image/jpeg', 86).toString('base64');
}

export function danangBooks() {
  return shelves.map(([schoolId, majorId, name, color, subjects]) => {
    const school = findSchool(schoolId);
    const major = listMajors(schoolId).find(entry => entry.id === majorId);
    if (school?.region !== 'Đà Nẵng' || !major) throw new Error('Kiểm tra danh mục ' + schoolId + '/' + majorId);
    const key = 'danang:' + schoolId + ':' + majorId;
    const user = { _id: demoId(key), email: 'books.' + schoolId + '.' + majorId + '@edushare.example',
      schoolId, majorId, name, region: school.region, role: 'student', status: 'active', points: 0 };
    const books = subjects.map((subject, index) => ({
      _id: demoId(key + ':' + subject), owner: String(user._id), subject, title: 'Giáo trình ' + subject,
      type: index % 2 ? 'points' : 'sale', category: 'Giáo trình', price: [35000, 15, 45000, 20][index],
      status: 'approved', condition: 'Sách còn đủ trang, bìa nguyên vẹn.',
      description: 'Giáo trình môn ' + subject + ' dành cho sinh viên ngành ' + major.name + '. Giao trực tiếp tại ' + school.name + '.',
      cover: cover(subject, major.name, color, index), coverIllustration: true,
    }));
    return { user, books };
  });
}
