export type CoverModel = {
  samples: number;
  classes: { label: string; logPrior: number; logDenominator: number; counts: Record<string, number> }[];
};

export const normalizeCoverText = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd');

const ignored = new Set(['giao', 'trinh', 'bai', 'giang', 'de', 'cuong', 'on', 'tap', 'bo', 'co', 'ban', 'va', 'cho', 'cua', 'dai', 'hoc']);
export function coverFeatures(text: string) {
  const words = (normalizeCoverText(text).match(/[a-z][a-z0-9]+/g) ?? []).filter(word => !ignored.has(word));
  return [...new Set([...words, ...words.slice(1).map((word, index) => words[index] + ' ' + word)])];
}

export function predictCoverSubject(model: CoverModel, text: string) {
  const observed = coverFeatures(text);
  const features = observed.filter(feature => model.classes.some(item => Object.hasOwn(item.counts, feature)));
  if (features.length < 2) return '';
  const ranked = model.classes.map(item => ({
    label: item.label,
    score: features.reduce((score, feature) => score +
      Math.log(1 + (Object.hasOwn(item.counts, feature) ? item.counts[feature] : 0)) - item.logDenominator, item.logPrior),
  })).sort((a, b) => b.score - a.score);
  return ranked[0].score - ranked[1].score >= 0.85 ? ranked[0].label : '';
}
