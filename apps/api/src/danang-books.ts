// Khai báo sách theo ngành cho bộ dữ liệu thử nghiệm tại Đà Nẵng.
import { readFileSync } from 'node:fs';
import { demoId } from './demo-fixtures.js';
import { findSchool, listMajors } from './modules/academic/catalog.js';

const shelves = [
  ['duytan', 'quan-tri-khach-san', 'Trần Ngọc Hân', [
    ['Quản trị khách sạn', 'Hotel Management and Operations', 'quan-tri-khach-san',
      'https://images-na.ssl-images-amazon.com/images/P/0470177144.01.L.jpg'],
    ['Nghiệp vụ lễ tân', 'Hotel Front Office Management', 'nghiep-vu-le-tan',
      'https://images-na.ssl-images-amazon.com/images/P/0470637528.01.L.jpg'],
    ['Quản trị buồng phòng', 'Hotel Housekeeping: Operations and Management', 'quan-tri-buong-phong',
      'https://images-na.ssl-images-amazon.com/images/P/0199451745.01.L.jpg'],
    ['Quản trị doanh thu khách sạn', 'Revenue Management for the Hospitality Industry', 'quan-tri-doanh-thu-khach-san',
      'https://images-na.ssl-images-amazon.com/images/P/1119790778.01.L.jpg'],
  ]],
  ['donga', 'luat', 'Lê Đức Hải', [
    ['Luật dân sự Việt Nam', 'Giáo trình Luật dân sự – Tập 1', 'luat-dan-su-viet-nam',
      'https://sachkhaiminh.com/giao-trinh-luat-dan-su-tap-1-nguyen-ngoc-dien'],
    ['Luật hình sự Việt Nam', 'Giáo trình Luật hình sự Việt Nam – Phần chung', 'luat-hinh-su-viet-nam',
      'https://sachkhaiminh.com/giao-trinh-luat-hinh-su-viet-nam-phan-chung'],
    ['Luật hiến pháp', 'Giáo trình Luật hiến pháp Việt Nam', 'luat-hien-phap',
      'https://sachkhaiminh.com/giao-trinh-luat-hien-phap-viet-nam'],
    ['Luật tố tụng dân sự', 'Giáo trình Luật tố tụng dân sự Việt Nam', 'luat-to-tung-dan-su',
      'https://sachkhaiminh.com/giao-trinh-luat-to-tung-dan-su-viet-nam-tai-ban-dai-hoc-luat-tp-hcm'],
  ]],
  ['due', 'ke-toan', 'Nguyễn Thảo Nhi', [
    ['Nguyên lý kế toán', 'Giáo trình Nguyên lý kế toán', 'nguyen-ly-ke-toan',
      'https://nxbxaydung.com.vn/giao-trinh-nguyen-ly-ke-toan-b4942.html'],
    ['Kế toán tài chính', 'Giáo trình Kế toán tài chính', 'ke-toan-tai-chinh',
      'https://sachkhaiminh.com/giao-trinh-ke-toan-tai-chinh-pgs-ts-tran-thi-kim-anh-chu-bien'],
    ['Kế toán quản trị', 'Giáo trình Kế toán quản trị', 'ke-toan-quan-tri',
      'https://newshop.vn/giao-trinh-ke-toan-quan-tri.html'],
    ['Kiểm toán căn bản', 'Giáo trình Kiểm toán căn bản', 'kiem-toan-can-ban',
      'https://nxblaodong.com.vn/giao-trinh-kiem-toan-can-ban-b12479.html'],
  ]],
  ['vku', 'marketing', 'Phạm Minh Khang', [
    ['Marketing căn bản', 'Giáo trình Marketing căn bản', 'marketing-can-ban',
      'https://nxblaodong.com.vn/giao-trinh-marketing-can-ban-b12515.html'],
    ['Marketing dịch vụ', 'Giáo trình Marketing dịch vụ', 'marketing-dich-vu',
      'https://nxblaodong.com.vn/giao-trinh-marketing-dich-vu-b12523.html'],
    ['Nghiên cứu marketing', 'Marketing Research: An Applied Orientation', 'nghien-cuu-marketing',
      'https://images-na.ssl-images-amazon.com/images/P/013473484X.01.L.jpg'],
    ['Marketing thương hiệu', 'Strategic Brand Management', 'marketing-thuong-hieu',
      'https://images-na.ssl-images-amazon.com/images/P/0134892496.01.L.jpg'],
  ]],
  ['dut', 'ky-thuat-co-khi', 'Đỗ Quang Huy', [
    ['Chi tiết máy', 'Giáo trình Nguyên lý – Chi tiết máy', 'chi-tiet-may',
      'https://nxblaodong.com.vn/giao-trinh-nguyen-ly-chi-tiet-may-b12502.html'],
    ['Công nghệ chế tạo máy', 'Giáo trình Kỹ thuật gia công cơ khí', 'cong-nghe-che-tao-may',
      'https://nxbxaydung.com.vn/giao-trinh-ky-thuat-gia-cong-co-khi-b3393.html'],
    ['Vẽ kỹ thuật cơ khí', 'Giáo trình Vẽ kỹ thuật cơ khí', 've-ky-thuat-co-khi',
      'https://sachkhaiminh.com/giao-trinh-ve-ky-thuat-co-khi'],
    ['Vật liệu cơ khí', 'Materials Science and Engineering: An Introduction', 'vat-lieu-co-khi',
      'https://images-na.ssl-images-amazon.com/images/P/1119453917.01.L.jpg'],
  ]],
  ['dau', 'kien-truc', 'Võ Mai Chi', [
    ['Nguyên lý thiết kế kiến trúc', 'Nguyên lý thiết kế kiến trúc dân dụng – Kiến trúc nhà ở', 'nguyen-ly-thiet-ke-kien-truc',
      'https://nxbxaydung.com.vn/nguyen-ly-thiet-ke-kien-truc-dan-dung-kien-truc-nha-o-b1366.html'],
    ['Lịch sử kiến trúc', 'Giáo trình Lịch sử kiến trúc', 'lich-su-kien-truc',
      'https://nxbxaydung.com.vn/giao-trinh-lich-su-kien-truc-b3664.html'],
    ['Cấu tạo kiến trúc', 'Cấu tạo kiến trúc', 'cau-tao-kien-truc',
      'https://nxbxaydung.com.vn/cau-tao-kien-truc-b3753.html'],
    ['Kiến trúc cảnh quan', 'Kiến trúc cảnh quan', 'kien-truc-canh-quan',
      'https://nxbxaydung.com.vn/kien-truc-canh-quan-b1186.html'],
  ]],
  ['ufl', 'ngon-ngu-anh', 'Hồ Khánh Linh', [
    ['Ngữ âm tiếng Anh', 'English Phonetics and Phonology', 'ngu-am-tieng-anh',
      'https://images-na.ssl-images-amazon.com/images/P/052171740X.01.L.jpg'],
    ['Ngữ pháp tiếng Anh', 'English Grammar in Use', 'ngu-phap-tieng-anh',
      'https://newshop.vn/english-grammar-in-use.html'],
    ['Biên dịch tiếng Anh', 'Introducing Translation Studies', 'bien-dich-tieng-anh',
      'https://images-na.ssl-images-amazon.com/images/P/1138912557.01.L.jpg'],
    ['Tiếng Anh học thuật', 'Academic Vocabulary in Use', 'tieng-anh-hoc-thuat',
      'https://images-na.ssl-images-amazon.com/images/P/110759166X.01.L.jpg'],
  ]],
  ['smp', 'y-khoa', 'Bùi Nhật Minh', [
    ['Giải phẫu người', 'Netter Atlas giải phẫu người', 'giai-phau-nguoi',
      'https://sachyhoc.vn/sach-atlas-giai-phau-nguoi-ban-so-7-2020'],
    ['Sinh lý học', 'Guyton and Hall Textbook of Medical Physiology', 'sinh-ly-hoc',
      'https://images-na.ssl-images-amazon.com/images/P/0323597122.01.L.jpg'],
    ['Bệnh học nội khoa', 'Bệnh học nội khoa – Tập 1', 'benh-hoc-noi-khoa',
      'https://sachyhoc.vn/sach-benh-hoc-noi-khoa-2022-tap-1'],
    ['Dược lý học', 'Rang & Dale’s Pharmacology', 'duoc-ly-hoc',
      'https://images-na.ssl-images-amazon.com/images/P/0323873952.01.L.jpg'],
  ]],
  ['fpt-danang', 'cong-nghe-thong-tin', 'Trần Gia Bảo', [
    ['Lập trình hướng đối tượng', 'Giáo trình C++ và lập trình hướng đối tượng', 'lap-trinh-huong-doi-tuong',
      'https://newshop.vn/giao-trinh-c-va-lap-trinh-huong-doi-tuong.html'],
    ['Thiết kế web', 'HTML & CSS: Design and Build Websites', 'thiet-ke-web',
      'https://images-na.ssl-images-amazon.com/images/P/1118008189.01.L.jpg'],
    ['Trí tuệ nhân tạo', 'Artificial Intelligence: A Modern Approach', 'tri-tue-nhan-tao',
      'https://images-na.ssl-images-amazon.com/images/P/0134610997.01.L.jpg'],
    ['An ninh mạng', 'Quản trị an toàn, an ninh mạng', 'an-ninh-mang',
      'https://sachkhaiminh.com/quan-tri-an-toan-an-ninh-mang-keisuke-kamata'],
  ]],
  ['ydn', 'dieu-duong', 'Nguyễn Hà My', [
    ['Điều dưỡng cơ bản', 'Fundamentals of Nursing', 'dieu-duong-co-ban',
      'https://images-na.ssl-images-amazon.com/images/P/0323547397.01.L.jpg'],
    ['Điều dưỡng nhi khoa', 'Wong’s Nursing Care of Infants and Children', 'dieu-duong-nhi-khoa',
      'https://images-na.ssl-images-amazon.com/images/P/0323776701.01.L.jpg'],
    ['Điều dưỡng cộng đồng', 'Foundations for Population Health in Community/Public Health Nursing', 'dieu-duong-cong-dong',
      'https://images-na.ssl-images-amazon.com/images/P/0323776884.01.L.jpg'],
    ['Điều dưỡng ngoại khoa', 'Lewis’s Medical-Surgical Nursing', 'dieu-duong-ngoai-khoa',
      'https://images-na.ssl-images-amazon.com/images/P/0323551491.01.L.jpg'],
  ]],
] as const;

export function danangBooks() {
  return shelves.map(([schoolId, majorId, name, subjects]) => {
    const school = findSchool(schoolId);
    const major = listMajors(schoolId).find(entry => entry.id === majorId);
    if (school?.region !== 'Đà Nẵng' || !major) throw new Error('Kiểm tra danh mục ' + schoolId + '/' + majorId);
    const key = 'danang:' + schoolId + ':' + majorId;
    const user = { _id: demoId(key), email: 'books.' + schoolId + '.' + majorId + '@edushare.example',
      schoolId, majorId, name, region: school.region, role: 'student', status: 'active', points: 0 };
    const books = subjects.map(([subject, title, file, coverSource], index) => ({
      _id: demoId(key + ':' + subject), owner: String(user._id), subject, title,
      type: index % 2 ? 'points' : 'sale', category: 'Giáo trình', price: [35000, 15, 45000, 20][index],
      status: 'approved', condition: 'Sách còn đủ trang, bìa nguyên vẹn.',
      description: 'Giáo trình môn ' + subject + ' dành cho sinh viên ngành ' + major.name + '. Giao trực tiếp tại ' + school.name + '.',
      cover: 'data:image/jpeg;base64,' + readFileSync(new URL('../assets/danang-covers/' + file + '.jpg', import.meta.url)).toString('base64'),
      coverSource,
    }));
    return { user, books };
  });
}
