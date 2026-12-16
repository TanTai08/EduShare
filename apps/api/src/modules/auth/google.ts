import { googleWebClientId } from '../../../../../packages/contracts/google-client.js';
import { Router } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { models } from '../../models.js';
import { fail } from '../../middlewares/errors.js';
import { text } from '../../validation.js';
import { educationFields, validateEducation } from '../academic/selection.js';
import { credentials } from './validation.js';
import { matchesPassword } from './password.js';
import { mobileGoogleRoutes, mobileIdentity } from './google-mobile.js';
import { createSession } from './session.js';

export type GoogleVerifier = (token: string) => Promise<unknown>;

export function googleVerifier(): GoogleVerifier {
  const audience = googleWebClientId(process.env.GOOGLE_WEB_CLIENT_ID);
  const client = new OAuth2Client(audience);
  return async idToken => (await client.verifyIdToken({ idToken, audience })).getPayload();
}

const claims = z.object({
  sub: text(255), email: credentials.shape.email, email_verified: z.literal(true),
  name: z.string().optional(), hd: z.string().min(1).optional(),
});
const proof = z.object({ idToken: z.string().min(1).max(8192) });
const profile = z.object({ name: text(90), ...educationFields });

export function googleRoutes(verify?: GoogleVerifier) {
  const router = Router();
  if (verify) router.use('/auth/google/mobile', mobileGoogleRoutes(verify));
  router.post(['/auth/google/prepare', '/auth/google'], async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!verify) return fail(503, 'Máy chủ chưa cấu hình đăng nhập Google.');
    const { idToken } = proof.parse(req.body);
    const mobile = idToken.startsWith('mobile:');
    const result = claims.safeParse(mobile ? await mobileIdentity(idToken) : await verify(idToken).catch(() => null));
    async function consume() {
      if (mobile && !await mobileIdentity(idToken, true)) fail(401, 'Phiên Google đã hết hạn. Hãy chọn lại tài khoản.');
    }
    if (!result.success) return fail(401, 'Google chưa xác minh được tài khoản. Hãy chọn lại tài khoản Google.');
    const { sub, email, name, hd } = result.data;
    // A verified third-party email alone does not prove current control of that mailbox.
    if (!email.endsWith('@gmail.com') && !hd) return fail(403, 'Hãy dùng Gmail, Google Workspace hoặc đăng nhập bằng mật khẩu EduShare.');
    const existing = await models.users.findOne({ $or: [{ googleId: sub }, { email }] });
    if (existing && (existing.role !== 'student' || existing.status === 'locked')) {
      return fail(403, 'Tài khoản này không thể đăng nhập bằng Google.');
    }
    if (existing && (existing.email !== email || (existing.googleId && existing.googleId !== sub))) {
      return fail(409, 'Liên kết Google không khớp. Hãy đăng nhập bằng mật khẩu EduShare.');
    }
    const action = !existing ? 'register' : existing.googleId ? 'login' : 'link';
    if (req.path === '/auth/google/prepare') {
      res.json({ action, email, name: name?.trim().slice(0,90) || '' });
      return;
    }
    if (req.body.action !== action) return fail(409, 'Tài khoản đã thay đổi. Hãy chọn lại Google.');
    let user = existing;
    if (!user) {
      const input = profile.parse(req.body);
      const education = validateEducation(input);
      await consume();
      user = await models.users.create({ email, googleId: sub, name: input.name, ...education });
    } else if (!user.googleId) {
      const password = credentials.shape.password.parse(req.body.password);
      if (!await matchesPassword(password, user.password)) return fail(403, 'Mật khẩu EduShare chưa đúng.');
      await consume();
      user = await models.users.findOneAndUpdate({
        _id: user.id, email, role: 'student', status: { $ne: 'locked' }, password: user.password,
        googleId: { $exists: false },
      }, { $set: { googleId: sub } }, { new: true });
      if (!user) return fail(409, 'Không thể liên kết. Hãy thử lại.');
    } else await consume();
    res.status(action === 'register' ? 201 : 200).json(await createSession(user));
  });
  return router;
}
