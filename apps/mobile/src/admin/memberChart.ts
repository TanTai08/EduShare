import type { Stats } from './models';

// Keep the daily API series intact for CSV and desktop reports.
export function memberChart(rows: Stats['timeline'], desktop: boolean) {
  if (desktop || rows.length !== 30) return rows;

  return Array.from({ length: 5 }, (_, index) => {
    const days = rows.slice(index * 6, index * 6 + 6);
    return {
      date: days[0].date,
      until: days[5].date,
      members: days.reduce((sum, day) => sum + day.members, 0),
      posts: days.reduce((sum, day) => sum + day.posts, 0),
    };
  });
}
