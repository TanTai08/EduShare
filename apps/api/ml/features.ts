// Tính đặc trưng xếp hạng cho từng phiên mô phỏng bằng thuật toán của ứng dụng.
// Reuse the app's exact feature definitions. The labels update history only after scoring.
import { readFileSync, writeFileSync } from 'node:fs';
import { baseline, rank, type Item, type Signal } from '../src/modules/recommendations/rank.js';

type Dataset = {
  students: { id: string; school: string; major: string }[];
  documents: Item[];
  sessions: { student: string; time: number; candidates: string[]; actions: Record<string, Signal['kind']> }[];
};
const dir = new URL('./datasets/synthetic/', import.meta.url);
const data: Dataset = JSON.parse(readFileSync(new URL('dataset.json', dir), 'utf8'));
const students = new Map(data.students.map(s => [s.id, s]));
const docs = new Map(data.documents.map(d => [d.id, d]));
const history = new Map<string, Signal[]>();
const batches = data.sessions.map(({ student, time, candidates, actions }) => {
  const previous = history.get(student) || [];
  if (previous.some(s => s.at >= time)) throw new Error('Invalid session order');
  const items = [...new Set([...candidates, ...previous.map(e => e.id)])].map(id => docs.get(id)!);
  const { major, school } = students.get(student)!;
  const scores = rank(items, new Set(candidates), previous, { major, school }, undefined, time);
  // Keep the original random order for ties across all four methods.
  const rows = candidates.map(id => ({ x: scores.find(d => d.id === id)!.x, y: Number(id in actions) }));
  for (const [id, kind] of Object.entries(actions)) previous.push({ id, kind, at: time });
  history.set(student, previous);
  return { student, time, rows };
});
writeFileSync(new URL('samples.json', dir), JSON.stringify({ version: 1, baseline, batches }));
