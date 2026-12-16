import { randomBytes, randomInt } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { googleWebClientId } from '../../../../../packages/contracts/google-client.js';
import { models } from '../../models.js';
import { fail } from '../../middlewares/errors.js';
import { hashToken } from './session.js';
import type { GoogleVerifier } from './google.js';

const hex = z.string().regex(/^[a-f0-9]{64}$/);
const transfer = z.object({ verifier: hex, code: z.string().regex(/^\d{6}$/) });
const proof = z.object({ challenge: hex, idToken: z.string().min(1).max(8192) });
const verified = z.object({
  nonce: hex, email_verified: z.literal(true), email: z.string().email(),
  sub: z.string().min(1), name: z.string().optional(), hd: z.string().optional(),
  iat: z.number(), exp: z.number(),
});

export function mobileGoogleRoutes(verify: GoogleVerifier) {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/', (_req, res) => {
    res.set('X-Frame-Options', 'DENY').set('Referrer-Policy', 'strict-origin-when-cross-origin')
      .send(page(JSON.stringify(googleWebClientId(process.env.GOOGLE_WEB_CLIENT_ID)).replaceAll('<', '\\u003c')));
  });
  router.post('/confirm', async (req, res) => {
    const { challenge, idToken } = proof.parse(req.body);
    const result = verified.safeParse(await verify(idToken).catch(() => null));
    const now = Date.now();
    if (!result.success || result.data.nonce !== challenge || result.data.iat * 1000 < now - 300000 ||
        result.data.exp * 1000 <= now) return fail(401, 'Phiên Google không hợp lệ. Hãy bắt đầu lại từ EduShare.');
    const { sub, email, name, hd, exp } = result.data;
    const code = randomInt(1000000).toString().padStart(6, '0');
    await models.googleTransfers.create({
      _id: challenge, codeHash: hashToken(challenge + code), attempts: 0, sub, email, name, hd,
      expires: new Date(Math.min(now + 300000, exp * 1000)),
    });
    res.json({ code });
  });
  router.post('/claim', async (req, res) => {
    const { verifier, code } = transfer.parse(req.body);
    const challenge = hashToken(verifier);
    const pending = { _id: challenge, attempts: { $lt: 5 }, expires: { $gt: new Date() }, codeHash: { $exists: true } };
    const ticket = randomBytes(32).toString('hex');
    const record = await models.googleTransfers.findOneAndUpdate(
      { ...pending, codeHash: hashToken(challenge + code) },
      { $unset: { codeHash: 1 }, $set: { ticketHash: hashToken(ticket) } });
    if (!record) {
      await models.googleTransfers.updateOne(pending, { $inc: { attempts: 1 } });
      return fail(401, 'Mã sai hoặc đã hết hạn. Sau 5 lần sai, hãy bắt đầu lại.');
    }
    res.json({ idToken: 'mobile:' + challenge + ':' + ticket });
  });
  return router;
}

// Keep the challenge until expiry to block replay, even after consuming the ticket.
export async function mobileIdentity(token: string, consume = false) {
  const [, challenge, ticket] = token.split(':');
  if (!hex.safeParse(challenge).success || !hex.safeParse(ticket).success) return null;
  const filter = { _id: challenge, ticketHash: hashToken(ticket!), expires: { $gt: new Date() } };
  const record = consume
    ? await models.googleTransfers.findOneAndUpdate(filter, { $unset: { ticketHash: 1 } })
    : await models.googleTransfers.findOne(filter);
  return record && { sub: record.sub, email: record.email, name: record.name, hd: record.hd, email_verified: true };
}

function page(client: string) {
  return `<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Đăng nhập EduShare</title>
<style>
body{margin:0;background:#eff7f2;color:#103e30;font:16px/1.5 system-ui;display:grid;min-height:100svh;place-items:center}
main{box-sizing:border-box;width:min(92%,400px);padding:28px 16px;background:white;border:1px solid #d5e7dd;border-radius:20px;text-align:center}
b{color:#147955}h1{font-size:22px;margin:12px 0}p{color:#416458}#google{display:flex;justify-content:center}
output{font:bold 32px monospace;letter-spacing:5px;color:#137451}small{display:block;margin-top:20px}
</style><main><b>EduShare</b><h1>Tiếp tục với Google</h1>
<p id="message" role="status">Đang kết nối Google…</p><div id="google"></div><output></output>
<small>Chỉ tiếp tục nếu bạn vừa mở trang này từ ứng dụng EduShare trên máy của mình. Không chia sẻ mã với người khác.</small></main>
<script>
const challenge = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const message = document.querySelector('#message'), box = document.querySelector('#google');
async function confirmGoogle({credential}) {
  box.hidden = true;
  box.replaceChildren();
  message.textContent = 'Đang xác nhận…';
  try {
    const response = await fetch(location.pathname.replace(/[/]$/, '') + '/confirm', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({challenge,idToken:credential})
    });
    if (!response.ok) throw Error();
    const {code} = await response.json();
    message.textContent = 'Quay lại EduShare và nhập mã này trong 5 phút.';
    document.querySelector('output').textContent = code;
  } catch { message.textContent = 'Không xác nhận được. Hãy quay lại EduShare và thử lại.'; }
}
if (/^[a-f0-9]{64}$/.test(challenge)) {
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onerror = () => message.textContent = 'Không tải được Google. Kiểm tra kết nối và thử lại.';
  script.onload = () => {
    message.textContent = 'Chọn tài khoản để đăng nhập hoặc đăng ký.';
    google.accounts.id.initialize({client_id:${client},nonce:challenge,callback:confirmGoogle});
    google.accounts.id.renderButton(box,{theme:'outline',size:'large',text:'continue_with',locale:'vi'});
  };
  document.head.append(script);
} else message.textContent = 'Hãy mở lại từ nút Google trong ứng dụng EduShare.';
</script></html>`;
}
