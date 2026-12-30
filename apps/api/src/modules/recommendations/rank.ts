// Xếp hạng tài liệu bằng TF-IDF, độ tương đồng và trọng số hành vi.
export type Item = {
  id: string; title: string; subject: string; description?: string | null;
  school?: string | null; major?: string | null; downloads?: number | null;
};
export const weights = { search: 1, view: 2, read: 3, save: 4, download: 5, deal: 6, hide: -4 };
export type Signal = { id: string; kind: keyof typeof weights; at: number };
type Vector = Map<string, number>;
export const baseline = [.4, .25, .15, .1, .1];
type Model = { coefficients: number[]; intercept: number };

export function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
    .replace(/[^a-z0-9+#]+/g, ' ').trim();
}
function terms(text: string) {
  const words = normalize(text).split(' ').filter(Boolean);
  return [...words, ...words.slice(1).map((w, i) => words[i] + ' ' + w)];
}
function unit(v: Vector) {
  let sum = 0;
  for (const value of v.values()) sum += value * value;
  if (sum) for (const [key, value] of v) v.set(key, value / Math.sqrt(sum));
  return v;
}
function dot(a: Vector, b: Vector) {
  let score = 0;
  for (const [key, value] of a) score += value * (b.get(key) || 0);
  return score;
}

function tfidf(items: Item[]) {
  const df: Vector = new Map();
  const vectors = new Map<string, Vector>();
  for (const d of items) {
    const counts: Vector = new Map();
    for (const text of [d.title, d.title, d.subject, d.subject, d.description?.slice(0, 800) || '']) {
      for (const t of terms(text)) counts.set(t, (counts.get(t) || 0) + 1);
    }
    for (const t of counts.keys()) df.set(t, (df.get(t) || 0) + 1);
    vectors.set(d.id, counts);
  }
  for (const v of vectors.values()) {
    for (const [t, n] of v) v.set(t, (1 + Math.log(n)) * (1 + Math.log((1 + items.length) / (1 + df.get(t)!))));
    unit(v);
  }
  return vectors;
}

export function rank(items: Item[], candidates: Set<string>, history: Signal[],
  student: { school?: string | null; major?: string | null }, model?: Model, now = Date.now()) {
  const vectors = tfidf(items);
  const byId = new Map(items.map(d => [d.id, d]));
  const hidden = new Set(history.filter(s => s.kind === 'hide').map(s => s.id));
  // A repeated tap must not outweigh saving a document. Half-life is 30 days.
  const strongest = new Map<string, number>();
  for (const s of history) {
    if (!byId.has(s.id) || (hidden.has(s.id) && s.kind !== 'hide')) continue;
    const w = weights[s.kind] * 2 ** (-Math.max(0, now - s.at) / (30 * 86400000));
    if (Math.abs(w) > Math.abs(strongest.get(s.id) || 0)) strongest.set(s.id, w);
  }
  const profile: Vector = new Map(), subjects: Vector = new Map();
  for (const [id, w] of strongest) {
    const subject = normalize(byId.get(id)!.subject);
    if (subject) subjects.set(subject, (subjects.get(subject) || 0) + w);
    for (const [term, x] of vectors.get(id)!) profile.set(term, (profile.get(term) || 0) + w * x);
  }
  unit(profile);
  const confidence = Math.min(1, [...strongest.values()].reduce((sum, w) => sum + Math.abs(w), 0) / 4);
  const maxDownloads = Math.max(1, ...items.map(d => d.downloads || 0));
  const major = normalize(student.major || '');
  return items.filter(d => candidates.has(d.id) && !hidden.has(d.id)).map(d => {
    const content = confidence * dot(vectors.get(d.id)!, profile);
    // One sustained read sets the scale for affinity with this subject.
    const interest = Math.tanh((subjects.get(normalize(d.subject)) || 0) / weights.read);
    const related = !!major && (normalize(d.major || '') === major ||
      (' ' + normalize(d.title + ' ' + d.subject) + ' ').includes(' ' + major + ' '));
    const school = !!student.school && student.school === d.school;
    const popularity = Math.log1p(Math.max(0, d.downloads || 0)) / Math.log1p(maxDownloads);
    const x = [content, interest, Number(related), Number(school), popularity];
    const logit = (model?.coefficients || baseline).reduce((n, w, i) => n + w * x[i], model?.intercept || 0);
    const score = model ? 1 / (1 + Math.exp(-logit)) : logit;
    const reason = interest > .05 ? 'Bạn quan tâm đến ' + d.subject :
      content > .08 ? 'Tương tự tài liệu bạn quan tâm' :
      related ? 'Cùng ngành ' + student.major : school ? 'Từ trường của bạn' :
      popularity > .5 ? 'Nhiều lượt tải' : 'Khám phá học liệu mới';
    return { id: d.id, x, score, reason };
  }).sort((a, b) => b.score - a.score);
}
