// Xác định khoảng thời gian lọc dữ liệu quản trị theo giờ Việt Nam.
import { z } from 'zod';

const day = 86400000;
const timeZone = 'Asia/Ho_Chi_Minh';
const midnight = (s: string) => new Date(s + 'T00:00:00+07:00');
const params = z
  .object({
    days: z.coerce.number().int().min(0).max(90).optional(),
    from: z.string().date().optional(),
    to: z.string().date().optional(),
  })
  .refine(
    (v) => (!v.from && !v.to) || (v.days === undefined && !!v.from && !!v.to && v.from <= v.to),
    'Khoảng ngày không hợp lệ.',
  );

export function dateWindow(raw: unknown, defaultDays = 0) {
  const { from, to, days = defaultDays } = params.parse(raw);
  const last = to || new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());
  const end = new Date(midnight(last).getTime() + day);
  const start = from ? midnight(from) : new Date(end.getTime() - days * day);
  return { days: (end.getTime() - start.getTime()) / day, from: start, to: end, timeZone };
}
