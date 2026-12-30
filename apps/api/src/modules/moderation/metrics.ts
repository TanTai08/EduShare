// Tổng hợp chỉ số đánh giá chất lượng kiểm duyệt.
import type { ClientSession } from 'mongoose';
import { models } from '../../models.js';
import { dateWindow } from '../admin/dateWindow.js';
import { fail } from '../../middlewares/errors.js';

type Outcome = {
  priority: number;
  error?: boolean;
  duplicate?: number;
  repeated?: number[];
  sparse?: number[];
  scores?: { content: number; quality: number; mismatch: number };
};

// Keep a non-identifying event per committed run. A retry replaces the job but cannot erase history.
export async function recordRun(session: ClientSession, started: number, version: number,
  result: Outcome, auto: boolean, similar: number) {
  const flags: string[] = [];
  if ((result.duplicate ?? -1) >= similar) flags.push('duplicate');
  if (result.repeated?.length) flags.push('repeated');
  if (result.sparse?.length) flags.push('sparse');
  for (const key of ['content', 'quality', 'mismatch'] as const) {
    if ((result.scores?.[key] ?? 0) >= 50) flags.push(key);
  }
  await models.screeningRuns.create([{
    finished: new Date(), elapsed: Math.max(0, Date.now() - started), version,
    auto, failed: !!result.error, priority: result.priority, flags,
  }], { session });
}

export async function screeningMetrics(query: unknown) {
  const { days, from, to, timeZone } = dateWindow(query, 7);
  if (!days) return fail(400, 'Chọn khoảng thời gian thống kê.');
  const [report] = await models.screeningRuns.aggregate([
    { $match: { finished: { $gte: from, $lt: to } } },
    { $facet: {
      daily: [
        { $group: {
          _id: { $dateToString: { date: '$finished', timezone: timeZone, format: '%Y-%m-%d' } },
          total: { $sum: 1 }, auto: { $sum: { $cond: ['$auto', 1, 0] } },
          failed: { $sum: { $cond: ['$failed', 1, 0] } }, elapsed: { $sum: '$elapsed' },
        } },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, date: '$_id', total: 1, auto: 1, failed: 1, elapsed: 1 } },
      ],
      flags: [{ $unwind: '$flags' }, { $sortByCount: '$flags' }],
      tiers: [{ $match: { failed: false } }, { $sortByCount: '$priority' }],
    } },
  ]);
  return { ...report, from, to };
}
