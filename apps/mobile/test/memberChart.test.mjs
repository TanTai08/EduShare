// Kiểm thử dữ liệu biểu đồ thành viên.
import assert from 'node:assert/strict';
import test from 'node:test';
import { memberChart } from '../src/admin/memberChart.ts';

const rows = Array.from({ length: 30 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 10, 17 + i)).toISOString().slice(0, 10),
  members: i + 1,
  posts: 0,
}));

test('30 mobile days form five consecutive six-day totals across months', () => {
  const grouped = memberChart(rows, false);
  assert.deepEqual(grouped.map(r => r.members), [21, 57, 93, 129, 165]);
  assert.equal(grouped[2].date, '2026-11-29');
  assert.equal(grouped[2].until, '2026-12-04');
  assert.equal(grouped[4].until, '2026-12-16');
  assert.equal(rows.length, 30);
});

test('keep daily values on desktop and for short mobile ranges', () => {
  assert.equal(memberChart(rows, true), rows);
  for (const days of [7, 14]) {
    const series = rows.slice(0, days);
    assert.equal(memberChart(series, false), series);
  }
});
