// Kiểm thử xử lý ngày và khoảng thời gian trên giao diện.
import test from 'node:test';
import assert from 'node:assert/strict';
import { monthDays, vnToday, offsetDay, periodQuery, timeLabel } from '../src/admin/dateSelection.ts';
import { memberChart } from '../src/admin/memberChart.ts';
test('Vietnam calendar handles local midnight, leap day and month boundaries', () => {
  assert.equal(vnToday(Date.parse('2026-12-31T17:00Z')), '2027-01-01');
  assert.equal(monthDays('2024-02').filter(Boolean).length, 29);
  assert.equal(monthDays('2026-12')[1], '2026-12-01');
  const range = { from: offsetDay('2026-12-16', -29), to: '2026-12-16' };
  assert.equal(timeLabel(range), '17/11/2026 – 16/12/2026');
  assert.equal(periodQuery(range), 'from=2026-11-17&to=2026-12-16');
});
test('custom chart includes a partial last group', () => {
  const rows = Array.from({ length: 31 }, (_, i) => ({ date: offsetDay('2026-01-01', i), members: 1, posts: 0 }));
  const chart = memberChart(rows, false);
  assert.equal(chart.at(-1).until, '2026-01-31');
  assert.equal(
    chart.reduce((total, r) => total + r.members, 0),
    31,
  );
});
