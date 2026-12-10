import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import { pdfDownloadReward } from '../../../../../packages/contracts/index.js';
import { models } from '../../models.js';
import { delta } from '../points/service.js';

const secret = randomBytes(32);
const signature = (payload: string) => createHmac('sha256', secret).update(payload).digest('base64url');

export function downloadRewardToken(doc: string, reader: string) {
  const payload = [doc, reader, Date.now() + 5 * 60_000].join('.');
  return payload + '.' + signature(payload);
}

export async function applyDownloadReward(token: unknown, doc: string, owner?: string | null) {
  if (!owner || typeof token !== 'string') return;
  const [document, reader, expiry, mac] = token.split('.');
  if (document !== doc || !reader || reader === owner || !expiry || Number(expiry) <= Date.now() || !mac) return;
  const expected = signature([document, reader, expiry].join('.'));
  const received = Buffer.from(mac);
  if (received.length !== expected.length || !timingSafeEqual(received, Buffer.from(expected))) return;
  const key = 'pdf-download:' + doc + ':' + reader;
  await mongoose.connection.transaction(async session => {
    if (await models.points.exists({ key }).session(session)) return;
    await delta(owner, key, pdfDownloadReward, 'Sinh viên tải PDF đã chia sẻ', session);
  }).catch(error => {
    if ((error as { code?: number }).code !== 11000) console.error('PDF download reward failed');
  });
}
