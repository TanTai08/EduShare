import { Router } from 'express';
import { scryptSync, timingSafeEqual } from 'node:crypto';
import { models } from '../../models.js';
import { auth } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { text } from '../../validation.js';
import { educationFields, validateEducation } from '../academic/selection.js';
import { disconnectRealtime } from '../realtime/socket.js';
import { credentials } from './validation.js';
import { createSession, hashToken } from './session.js';
import { checkMailboxDomain } from './email.js';
import { hashPassword } from './password.js';

const router = Router();

router.post('/auth/register', async (req, res) => {
  const input = credentials.extend({ name: text(90), ...educationFields }).parse(req.body);
  const education = validateEducation(input);
  await checkMailboxDomain(input.email);
  const password = await hashPassword(input.password);
  const user = await models.users.create({ name: input.name, email: input.email, ...education, password });
  res.status(201).json(await createSession(user));
});
router.post('/auth/login', async (req, res) => {
  const input = credentials.parse(req.body);
  const user = await models.users.findOne({ email: input.email });
  const [salt, expected] = (user?.password ?? ':').split(':');
  if (!user || !expected || !timingSafeEqual(Buffer.from(expected, 'hex'), scryptSync(input.password, salt, 64))) {
    return fail(401, 'Email hoặc mật khẩu chưa đúng.');
  }
  if (user.status === 'locked') return fail(403, 'Tài khoản đã bị khóa.');
  res.json(await createSession(user));
});
router.post('/auth/logout', async (req, res) => {
  await auth(req);
  const tokenHash = hashToken(req.get('authorization')!.slice(7));
  await models.tokens.deleteOne({ hash: tokenHash });
  disconnectRealtime(req, { tokenHash });
  res.sendStatus(204);
});

export default router;
