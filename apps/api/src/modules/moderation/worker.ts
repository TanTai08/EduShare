// Xử lý hàng đợi kiểm duyệt nền và xét điều kiện tự động duyệt bài.
import { recordRun } from './metrics.js';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { models } from '../../models.js';
import { decidePost, inspectPendingPdf } from '../admin/routes.js';
import { prepareStudy } from '../study/content.js';
import { analyze } from './analysis.js';
import { config } from './queue.js';
import type { gemini } from '../ai/gemini.js';

// A lease permits recovery after a restart. Every write checks the token and document revision.
export async function processNext(ask?: typeof gemini) {
  const { settings, version } = await config();
  if (settings.mode === 'off') return false;
  const token = randomUUID();
  let job = await models.moderationJobs.findOneAndUpdate(
    { $or: [{ state: 'queued' }, { state: 'running', lease: { $lt: new Date() } }] },
    { state: 'running', token, lease: new Date(Date.now() + 180000) },
    { sort: { updatedAt: 1 }, new: true },
  );
  // Revisit recommendations made in manual mode or by the old review-only flow.
  // Do not touch resolved posts, stale revisions or intentional demo fixtures.
  if (!job && settings.mode === 'auto') {
    const [candidate] = await models.moderationJobs.aggregate([
      {
        $match: {
          state: 'done',
          auto: false,
          priority: 0,
          'result.score': { $gte: 0, $lte: 19 },
          'result.priority': 0,
          'result.error': { $ne: true },
          'result.scores': { $type: 'object' },
        },
      },
      { $project: { docId: { $convert: { input: '$_id', to: 'objectId', onError: null } }, revision: 1 } },
      {
        $lookup: {
          from: models.docs.collection.name,
          localField: 'docId',
          foreignField: '_id',
          pipeline: [{ $project: { status: 1, fileName: 1, updatedAt: 1 } }],
          as: 'doc',
        },
      },
      { $unwind: '$doc' },
      {
        $match: {
          'doc.status': 'pending',
          'doc.fileName': { $not: /^edushare-risk-demo-v1-[1-5]\.pdf$/ },
          $expr: { $eq: ['$revision', '$doc.updatedAt'] },
        },
      },
      { $limit: 1 },
    ]);
    if (candidate)
      job = await models.moderationJobs.findOneAndUpdate(
        {
          _id: candidate._id,
          revision: candidate.revision,
          state: 'done',
          priority: 0,
          auto: false,
        },
        { state: 'running', token, lease: new Date(Date.now() + 180000) },
        { new: true },
      );
  }
  if (!job) return false;
  const started = Date.now();
  let reviewOnly = false;
  const id = job.id,
    guard = { _id: id, token, state: 'running' };
  const unchanged = { _id: id, status: 'pending', updatedAt: job.revision };
  try {
    const doc = await models.docs.findOne(unchanged).select('+pdf +storedPdfUrl +coverHash');
    if (!doc) {
      await models.moderationJobs.updateOne(guard, { state: 'obsolete' });
      return true;
    }
    // Reuse only completed AI checks on the exact same revision. Recompute local
    // risk, duplicate matches and eligibility under the current policy.
    const previous =
      job.priority === 0 && job.result?.priority === 0 && !job.result.error ? job.result.scores : undefined;
    const { result, vector } = await analyze(
      doc,
      settings,
      ask,
      previous
        ? {
            content: previous.content,
            quality: previous.quality,
            mismatch: previous.mismatch,
            complete: true,
            issues: [],
          }
        : undefined,
    );
    reviewOnly = /^edushare-risk-demo-v1-[1-5]\.pdf$/.test(doc.fileName || '');
    const auto =
      settings.mode === 'auto' &&
      !reviewOnly &&
      result.priority === 0 &&
      'score' in result &&
      typeof result.score === 'number' &&
      result.score >= 0 &&
      result.score <= 19;
    const inspection = auto ? await inspectPendingPdf(id) : undefined;
    await mongoose.connection.transaction(async (session) => {
      // Serializes concurrent workers against config changes and duplicate approvals.
      const current = await models.moderationConfigs.updateOne(
        { _id: 'policy', version },
        { $inc: { runs: 1 } },
        { session, timestamps: false },
      );
      if (!current.matchedCount || !(await models.docs.exists(unchanged).session(session))) throw Error('stale');
      if (vector) {
        if (auto && (await models.vectors.exists({ _id: { $ne: id }, hash: vector.hash }).session(session)))
          throw Error('duplicate');
        await models.vectors.updateOne({ _id: id }, vector, { upsert: true, session });
      }
      const saved = await models.moderationJobs.updateOne(
        guard,
        { state: 'done', auto, reviewOnly, sampled: false, configVersion: version, result, priority: result.priority },
        { session },
      );
      if (!saved.matchedCount) throw Error('expired');
      if (!reviewOnly) await recordRun(session, started, version, result, auto, settings.similar);
      if (auto) await decidePost('AI', id, 'approved', '', session, inspection);
      else
        await models.moderationLog.create(
          [{ actor: 'AI', target: id, kind: 'screen', action: 'review', note: result.reasons.join(' ').slice(0, 500) }],
          { session },
        );
    });
    if (inspection?.prepare) void prepareStudy(id).catch(() => undefined);
  } catch {
    const result = { priority: 1, error: true, reasons: ['Không thể hoàn tất kiểm tra tự động. Chuyển admin xác minh.'] };
    await mongoose.connection.transaction(async session => {
      const saved = await models.moderationJobs.updateOne(guard, {
        state: 'done', priority: 1, auto: false, configVersion: version, result,
      }, { session });
      if (saved.matchedCount && !reviewOnly) await recordRun(session, started, version, result, false, settings.similar);
    });
  }
  return true;
}
export function startWorker() {
  const tick = async () => {
    let busy = false;
    try {
      busy = await processNext();
    } catch {
      console.warn('Chưa xử lý được hàng đợi kiểm duyệt.');
    }
    setTimeout(tick, busy ? 500 : 10000).unref();
  };
  void tick();
}
