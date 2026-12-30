// Xử lý yêu cầu khôi phục mật khẩu và xác minh mã OTP.
import { Router } from 'express';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { fail } from '../../middlewares/errors.js';
import { disconnectRealtime } from '../realtime/socket.js';
import { credentials } from './validation.js';
import { hashToken } from './session.js';
import { hashPassword } from './password.js';
import type { ResetMailer } from './email.js';

const minute = 60_000;
const invalid = () => fail(400, 'Mã OTP không đúng, đã hết hạn hoặc đã dùng hết số lần thử.');
const unavailable = () => fail(503, 'Chưa cấu hình dịch vụ gửi mã qua Gmail.');
const digest = (secret: string, nonce: string, code: string) =>
  createHmac('sha256', secret).update('edushare-reset:' + nonce + ':' + code).digest('hex');

async function limit(key: string, max: number, session?: mongoose.ClientSession) {
  const hour = Math.floor(Date.now() / 3600000);
  const counter = await models.resetLimits.findOneAndUpdate({ _id: hashToken(key + ':' + hour) },
    { $inc: { count: 1 }, $setOnInsert: { expires: new Date((hour + 1) * 3600000) } },
    { upsert: true, new: true, session });
  if (counter.count! > max) fail(429, 'Đã yêu cầu quá nhiều mã. Vui lòng thử lại sau.');
}

export function recoveryRoutes(mailer?: ResetMailer) {
  const router = Router();
  router.post('/auth/forgot-password', async (req, res) => {
    if (!mailer) return unavailable();
    const { email } = credentials.pick({ email: true }).parse(req.body);
    await limit('ip:' + req.ip, 30);
    const now = Date.now();
    const _id = hashToken(email);
    const user = await models.users.findOne({ email, role: 'student', status: { $ne: 'locked' } }).select('_id');
    const nonce = randomBytes(16).toString('hex');
    const code = randomInt(1000000).toString().padStart(6, '0');
    // One slot per address. Concurrent requests cannot both reserve the same minute.
    try {
      await mongoose.connection.transaction(async session => {
        await models.resets.findOneAndUpdate({ _id, nextSend: { $lte: new Date(now) } }, {
          $set: { user: user?.id || '', nonce, digest: digest(mailer.secret, nonce, code), attempts: 0,
            expires: new Date(now + 5 * minute), nextSend: new Date(now + minute) },
        }, { upsert: true, session });
        await limit('email:' + email, 5, session);
      });
    } catch (error) {
      if ((error as {code?:number}).code === 11000) return fail(429, 'Vui lòng đợi 60 giây trước khi gửi lại mã.');
      throw error;
    }
    // Return the same response for unknown, locked and active student addresses.
    res.status(202).json({ retryAfter: 60 });
    if (user) {
      try { await mailer.send(email, code); }
      catch {
        console.error('Không gửi được OTP. Kiểm tra cấu hình Gmail SMTP.');
        await models.resets.updateOne({ _id, nonce }, { $set: { attempts: 5 } })
          .catch(() => console.error('Không cập nhật được trạng thái gửi OTP.'));
      }
    }
  });

  router.post('/auth/reset-password', async (req, res) => {
    if (!mailer) return unavailable();
    const { email, code, password } = credentials.extend({ code: z.string().regex(/^\d{6}$/, 'Nhập đủ 6 chữ số OTP.') }).parse(req.body);
    const _id = hashToken(email);
    const row = await models.resets.findOneAndUpdate({
      _id, expires: { $gt: new Date() }, attempts: { $lt: 5 },
    }, { $inc: { attempts: 1 } });
    if (!row?.user || !row.digest || !row.nonce || !timingSafeEqual(
      Buffer.from(row.digest, 'hex'), Buffer.from(digest(mailer.secret, row.nonce, code), 'hex'))) return invalid();
    const encoded = await hashPassword(password);
    await mongoose.connection.transaction(async session => {
      const consumed = await models.resets.deleteOne({ _id, nonce: row.nonce, expires: { $gt: new Date() } }, {session});
      if (!consumed.deletedCount) return invalid();
      const changed = await models.users.updateOne({ _id: row.user, email, role: 'student', status: { $ne: 'locked' } },
        { $set: { password: encoded } }, {session});
      if (!changed.matchedCount) return invalid();
      await models.tokens.deleteMany({user:row.user}, {session});
    });
    disconnectRealtime(req, { userId: row.user });
    res.sendStatus(204);
  });
  return router;
}
