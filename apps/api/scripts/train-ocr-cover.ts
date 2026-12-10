import { readFileSync, writeFileSync } from 'node:fs';
import { coverFeatures, predictCoverSubject, type CoverModel } from '../src/modules/ai/cover/classifier.js';

const assets = new URL('../assets/cover-model/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('titles.json', assets), 'utf8')) as
  Record<string, { train: string[]; validation: string[] }>;
const labels = Object.entries(data);
const samples = labels.reduce((total, [, rows]) => total + rows.train.length, 0);
const vocabulary = new Set(labels.flatMap(([, rows]) => rows.train.flatMap(coverFeatures)));
const model: CoverModel = {
  samples,
  classes: labels.map(([label, rows]) => {
    const features = rows.train.flatMap(coverFeatures);
    const counts = Object.create(null) as Record<string, number>;
    for (const feature of features) counts[feature] = (counts[feature] ?? 0) + 1;
    return { label, counts, logPrior: Math.log(rows.train.length / samples), logDenominator: Math.log(features.length + vocabulary.size) };
  }),
};
writeFileSync(new URL('model.json', assets), JSON.stringify(model, null, 2) + '\n');
const cases = labels.flatMap(([label, rows]) => rows.validation.map(title => ({ label, title, predicted: predictCoverSubject(model, title) })));
const correct = cases.filter(test => test.predicted === test.label).length;
console.log(`Huấn luyện: ${samples} tiêu đề, ${labels.length} nhóm. Kiểm tra: ${correct}/${cases.length} đúng, ${cases.filter(test => !test.predicted).length} bỏ trống vì thiếu căn cứ.`);
console.table(cases.filter(test => test.predicted !== test.label));
