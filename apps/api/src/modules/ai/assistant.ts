// Phân tích câu hỏi, tìm từ khóa tài liệu và hướng dẫn sử dụng EduShare.
import { handoffDailyRewardLimit, pdfDailyRewardLimit, pdfRewardBands, pdfUploadMaxMb, pointsShareReward,
  standardHandoffReward, type AssistantSource } from '../../../../../packages/contracts/index.js';

export const normalizeAssistantText = (value: string) =>
  value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');
const rewardBands = pdfRewardBands.map(band => band.label + ' được +' + band.points).join(', ');

const pointGuide = {
  intro: 'EduPoints là điểm dùng để đổi sách giấy trên EduShare. Bạn có thể tích điểm khi chia sẻ PDF đủ điều kiện hoặc giao nhận sách qua QR. Xem số dư trong Cá nhân → Ví điểm.',
  balance: 'Bạn có thể xem số dư và lịch sử EduPoints trong Cá nhân → Ví điểm.',
  earn: `PDF tải lên trực tiếp có thể được cộng điểm sau khi duyệt và kiểm tra trùng: ${rewardBands} EduPoints. Tối đa ${pdfDailyRewardLimit} tệp được thưởng mỗi ngày. Lượt tải xuống không cộng điểm.`,
  handoff: `Giao nhận thành công qua QR cộng 2 điểm cho người nhận. Người đăng có thể được thưởng ${pointsShareReward} điểm cho ba lượt Đổi điểm đủ điều kiện đầu tiên và ${standardHandoffReward} điểm cho các lượt đủ điều kiện tiếp theo. Thưởng người đăng tối đa ${handoffDailyRewardLimit} lượt mỗi ngày, thưởng Đổi điểm giữa cùng một cặp cách nhau ít nhất 7 ngày.`,
  spend: 'Với bài Đổi điểm, mở chi tiết sách, chọn Dùng EduPoints & hẹn nhận rồi gửi lịch. Điểm được tạm giữ khi người đăng chấp nhận lịch, hoàn lại nếu hủy trước khi hoàn tất, và chuyển cho người đăng sau khi người nhận quét QR. Cần đủ điểm khi chốt lịch.',
};
const appGuide = {
  download: 'Mở bài Tài liệu số, chọn Đọc trực tuyến hoặc Tải xuống miễn phí. Bạn không cần EduPoints để đọc hay tải PDF.',
  receive: 'Sách giấy nhận trong cùng khu vực. Mở bài → Chat riêng 1-1 để trao đổi → đặt hẹn nhận. Khi gặp nhau, người nhận quét mã QR do người đăng tạo để hoàn tất. Với bài bán, giá niêm yết tính bằng VNĐ.',
  upload: `Bấm nút + → File miễn phí. Bạn có thể chọn PDF, DOC hoặc DOCX tối đa ${pdfUploadMaxMb} MB. Máy chủ chuyển Word sang PDF, sau đó bài được gửi duyệt.`,
  history: 'Mở Cá nhân → Lịch sử giao dịch để xem lịch hẹn, trạng thái và mã QR ở giao dịch đang chờ giao nhận.',
  search: 'EduShare giúp tìm sách giấy, đọc tài liệu số, đăng học liệu và đổi sách bằng EduPoints. Tìm tài liệu ở Trang chủ, vào Cá nhân để xem ví điểm và giao dịch.',
  browse: 'Bạn có thể tìm tên tài liệu hoặc môn học trong Trang chủ. PDF có thể xem toàn quốc. Sách giấy chỉ giao nhận trong cùng khu vực.',
};
export const assistantFacts = [...Object.values(pointGuide), ...Object.values(appGuide)];

export function assistantGuide(question: string, balance: number) {
  const q = normalizeAssistantText(question);
  if (/\bedupoints la gi\b|\bdiem la gi\b/.test(q)) return pointGuide.intro;
  if (/\b(app|edushare)\b.*\b(lam gi|la gi|su dung|dung the nao|chuc nang|tinh nang)\b/.test(q)) return appGuide.search;
  if (/\b(bao nhieu diem|bao nhieu edupoints|may diem|so du|con diem|vi diem|diem cua toi|diem cua minh|diem hien tai)\b/.test(q)
    && !/\b(lay|doi|mua|gia|ton|duoc|thuong)\b/.test(q)) {
    return 'Số dư hiện tại của bạn là ' + balance.toLocaleString('vi-VN') + ' EduPoints. ' + pointGuide.balance;
  }
  if (/\b(tai xuong|tai ve|doc online|doc truc tuyen)\b/.test(q)
    || /\bpdf\b.*\b(mat diem|ton diem|can diem|mien phi khong)\b/.test(q)) return appGuide.download;
  if (/\b(lich su giao dich|xem giao dich|kiem tra lich hen)\b/.test(q)) return appGuide.history;
  if (/\b(kiem|nhan|cong|thuong|tich|lay)\b.*\b(diem|edupoints)\b|\b(diem|edupoints)\b.*\b(tu dau|bang cach nao)\b/.test(q)) {
    return /\b(qr|giao nhan|giao dich|doi diem)\b/.test(q) ? pointGuide.handoff : pointGuide.earn;
  }
  if (/\b(doi diem|dung diem|dung edupoints|cach doi edupoints|khong du diem|tru diem|hoan diem)\b/.test(q)
    && !/\b(tim|co sach|co giao trinh)\b/.test(q)) return pointGuide.spend;
  if (/\bnhan tai lieu\b/.test(q) && !/\b(qr|giao nhan|dat hen)\b/.test(q)) return appGuide.receive + '\n\n' + appGuide.download;
  if (/\b(qr|dat hen|giao nhan)\b|\b(cach nhan|nhan sach)\b/.test(q)) return appGuide.receive;
  if (/\b(dang tai lieu|dang tep|dang file|dang docx|dang pdf|tai len|dang sach|gui duyet)\b/.test(q)) return appGuide.upload;
}

const filler = new Set('tim cho minh toi muon can co khong tai lieu ve mot nao cac ban voi giup sach giao trinh pdf mien phi on thi bai xin o va cua them loai nhung'.split(' '));
export function assistantSearch(question: string, previous?: string) {
  const q = normalizeAssistantText(question);
  const digital = /\b(pdf|mien phi|file|tai lieu so)\b/.test(q);
  const printed = !digital && /\b(sach giay|ban in|ban photo)\b/.test(q);
  const words = (value: string) => [...new Set((normalizeAssistantText(value).match(/[a-z0-9]+/g) ?? [])
    .filter(word => word.length >= 2 && !filler.has(word)))].slice(0, 8);
  const terms = words(question).filter(word => !['con', 'thi', 'sao', 'giay', 'ban', 'in', 'photo'].includes(word));
  const followUp = !terms.length && /\b(con|thi sao|loai nao|them)\b/.test(q);
  const previousTerms = followUp && previous ? words(previous) : [];
  return { terms: terms.length ? terms : previousTerms, digital, printed,
    lookup: followUp || /\b(tim|co|sach|giao trinh|pdf|tai lieu|slide|de thi)\b/.test(q) };
}

const vietnameseLetters: Record<string, string> = {
  a: 'aàáảãạăằắẳẵặâầấẩẫậ', e: 'eèéẻẽẹêềếểễệ', i: 'iìíỉĩị',
  o: 'oòóỏõọôồốổỗộơờớởỡợ', u: 'uùúủũụưừứửữự', y: 'yỳýỷỹỵ', d: 'dđ',
};
export function assistantTermPattern(term: string) {
  const pattern = Array.from(term.replace(/[^a-z0-9]/g, ''), character =>
    vietnameseLetters[character] ? '[' + vietnameseLetters[character] + ']' : character).join('');
  return new RegExp(pattern, 'iu');
}

export type AssistantResult = { mode: 'ai' | 'catalog' | 'guide'; answer: string; sources: AssistantSource[] };
