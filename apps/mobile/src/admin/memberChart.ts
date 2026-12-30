// Chuẩn bị dữ liệu biểu đồ thành viên.
import type { Stats } from './models';

// Group only the chart. CSV exports keep the API's daily rows.
export function memberChart(rows: Stats['timeline'], desktop: boolean) {
  if (rows.length <= (desktop ? 31 : 14)) return rows;
  const step = Math.ceil(rows.length / (desktop ? 12 : 5));
  return Array.from({ length: Math.ceil(rows.length / step) }, (_, index) => {
    const days = rows.slice(index * step, (index + 1) * step);
    return {
      date: days[0].date,
      until: days[days.length-1].date,
      members: days.reduce((sum, day) => sum + day.members, 0),
      posts: days.reduce((sum, day) => sum + day.posts, 0),
    };
  });
}
