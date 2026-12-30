// Lọc gợi ý theo ngành học, chủ đề và giới hạn tài liệu trùng trên trang chủ.
import { normalize, type Item, type Signal, rank } from './rank.js';

// Classify the material itself. A seller's degree is not a subject label.
const fields = [
  'luat|phap luat|phap ly|phap che|tu phap|to tung|hinh su|dan su|hien phap|kiem sat|cong phap|tu phap quoc te',
  'cntt|it|cong nghe thong tin|tin hoc|he thong thong tin|ky thuat so|may tinh|phan mem|lap trinh|c++|c#|python|java|javascript|thuat toan|giai thuat|cau truc du lieu|co so du lieu|csdl|sql|he dieu hanh|tri tue nhan tao|khoa hoc du lieu|an toan thong tin|an ninh mang|hoc may|thiet ke web',
  'kinh te|kinh doanh|thuong mai|marketing|quan tri doanh nghiep|quan tri hoc|quan tri nhan luc|logistics',
  'ke toan|kiem toan|tai chinh|ngan hang|chung khoan|ke toan thue',
  'y khoa|y hoc|dieu duong|giai phau|sinh ly|benh hoc|duoc hoc|duoc ly|y te|noi khoa|ngoai khoa',
  'dien tu|ky thuat dien|mach dien|vien thong|tu dong hoa|vi dieu khien|tin hieu',
  'co khi|co dien tu|che tao may|chi tiet may|co khi dong luc|o to',
  'xay dung|kien truc|ket cau|be tong|dia ky thuat',
  'su pham|giao duc|day hoc|mam non',
  'ngon ngu anh|tieng anh|english|ielts|toeic|anh van',
  'ngon ngu nhat|tieng nhat|jlpt',
  'ngon ngu han|tieng han|topik',
  'ngon ngu trung|tieng trung|hsk',
  'toan hoc|giai tich|dai so|xac suat|thong ke|hinh hoc|toan cao cap',
  'du lich|khach san|lu hanh|nha hang|le tan|nghiep vu buong|buong phong|quan tri luu tru|kinh doanh luu tru|dich vu luu tru|quan tri am thuc|quan tri khu nghi duong|hospitality|hotel management|front office|housekeeping',
  'truyen thong da phuong tien|bao chi|quan he cong chung',
  'tieng phap|ngon ngu phap',
  'tam ly|tam ly hoc',
  'nong nghiep|nong hoc|trong trot',
  'thiet ke do hoa|my thuat|hoi hoa|do hoa',
].map(group => group.split('|'));

function contains(text: string, phrase: string) {
  return !!phrase && (' ' + text + ' ').includes(' ' + phrase + ' ');
}
function domains(text: string) {
  const result = new Set<number>();
  fields.forEach((words, index) => {
    if (words.some(word => contains(text, word))) result.add(index);
  });
  return result;
}
const general = new Set(['khac', 'tong hop', 'dai cuong', 'chuyen nganh', 'tai lieu', 'on tap', 'mon hoc', 'giao trinh', 'tai lieu hoc tap', 'co ban', 'bai tap', 'chung', 'de thi']);
function describe(item: Item) {
  const subject = normalize(item.subject);
  const text = normalize(item.title + ' ' + item.subject);
  return { subject: general.has(subject) ? '' : subject, text, areas: domains(text) };
}

type Topic = ReturnType<typeof describe>;
function similar(a: Topic, b: Topic) {
  if (a.subject && a.subject === b.subject) return 2;
  // Require a shared course or a specific phrase, not just two textbooks in one field.
  if ([a,b].some((d,i) => d.subject.includes(' ') && contains(i ? a.text : b.text, d.subject))) return 1;
  return fields.some(group => group.some(word =>
    (word.includes(' ') || word.includes('+') || word.includes('#') || word.length >= 5) &&
    contains(a.text, word) && contains(b.text, word))) ? 1 : 0;
}

export function recommend(items: Item[], candidates: Set<string>, history: Signal[],
  student: Parameters<typeof rank>[3], model?: Parameters<typeof rank>[4], source?: Item, now = Date.now()) {
  const topics = new Map(items.map(item => [item.id, describe(item)]));
  const major = normalize(student.major || '');
  const areas = domains(major);
  const anchor = source && describe(source);
  const interacted = new Map<string, Set<string>>();
  const engaged = new Set<string>();
  const hidden = new Set(history.filter(s => s.kind === 'hide').map(s => s.id));
  for (const event of history) {
    const subject = topics.get(event.id)?.subject;
    if (!subject || hidden.has(event.id) || now - event.at > 90 * 86400000) continue;
    if (['read', 'save', 'download', 'deal'].includes(event.kind)) engaged.add(subject);
    const distinct = interacted.get(subject) || new Set<string>();
    distinct.add(event.id);
    interacted.set(subject, distinct);
    if (distinct.size >= 2) engaged.add(subject);
  }
  const results = rank(items, candidates, history, student, model, now);
  const byId = new Map(items.map(item => [item.id, item]));
  const ranked = results.flatMap(row => {
    const topic = topics.get(row.id)!;
    const match = anchor ? similar(anchor, topic) : 0;
    if (anchor && (!match || row.id === source?.id)) return [];
    const relevant = contains(topic.text, major) || [...topic.areas].some(area => areas.has(area));
    const familiar = engaged.has(topic.subject);
    // History can promote an elective with no known discipline, but it cannot
    // turn an unrelated discipline into a match for the student's degree.
    const recurringElective = !topic.areas.size && (interacted.get(topic.subject)?.size ?? 0) >= 2;
    if (!anchor && major && !relevant && !recurringElective) return [];
    const reason = source ? (match === 2 ? 'Cùng môn ' + source.subject : 'Cùng chủ đề với tài liệu đang xem')
      : familiar ? 'Bạn quan tâm đến ' + byId.get(row.id)!.subject : relevant ? 'Phù hợp với ngành ' + student.major : row.reason;
    return [{ ...row, reason, priority: match * 4 + 2 * Number(relevant) + Number(familiar) }];
  }).sort((a,b) => b.priority - a.priority || b.score - a.score);
  if (anchor) return ranked;

  // Deduplicate the homepage only. Separate listings remain searchable.
  const titles = new Set<string>();
  const perSubject = new Map<string, number>();
  return ranked.filter(row => {
    const topic = topics.get(row.id)!;
    const title = normalize(byId.get(row.id)!.title);
    const key = topic.subject + '|' + title;
    const count = perSubject.get(topic.subject) || 0;
    if (titles.has(key) || (topic.subject && count >= 2)) return false;
    titles.add(key);
    perSubject.set(topic.subject, count + 1);
    return true;
  });
}
