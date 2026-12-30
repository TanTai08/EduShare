// Xử lý lựa chọn ngày và khoảng thời gian trên trang quản trị.
export type Period = { period?: string; from?: string; to?: string };
export const periods = [
  { id: '', name: 'Toàn thời gian' },
  { id: '1', name: 'Hôm nay' },
  { id: '7', name: '7 ngày qua' },
  { id: '30', name: '30 ngày qua' },
  { id: 'custom', name: 'Tùy chọn ngày' },
];
export const displayDate = (iso: string) => iso.split('-').reverse().join('/');
export const vnToday = (now = Date.now()) => new Date(now + 7 * 3600000).toISOString().slice(0, 10);
export const offsetDay = (iso: string, n: number) =>
  new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
export function timeLabel(v: Period) {
  return v.from && v.to
    ? displayDate(v.from) + ' – ' + displayDate(v.to)
    : periods.find((p) => p.id === v.period)?.name || periods[0].name;
}
export function periodQuery(v: Period) {
  return v.from && v.to ? 'from=' + v.from + '&to=' + v.to : 'days=' + (v.period || '0');
}
export function monthDays(month: string) {
  const first = new Date(month + '-01T00:00:00Z');
  const pad = (first.getUTCDay() + 6) % 7;
  first.setUTCMonth(first.getUTCMonth() + 1, 0);
  return Array.from({ length: Math.ceil((pad + first.getUTCDate()) / 7) * 7 }, (_, i) => {
    const n = i - pad + 1;
    return n > 0 && n <= first.getUTCDate() ? month + '-' + String(n).padStart(2, '0') : '';
  });
}
