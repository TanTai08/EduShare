// Kiểm tra tên miền email và gửi mã đặt lại mật khẩu qua Gmail.
import { Resolver } from 'node:dns/promises';
import { createTransport } from 'nodemailer';
import { fail } from '../../middlewares/errors.js';

export async function checkMailboxDomain(email: string) {
  const domain = email.split('@')[1];
  // Known mail domains also work behind DNS proxies that do not implement MX queries.
  if (['gmail.com', 'googlemail.com'].includes(domain)) return;
  if (/\.(example|invalid|localhost|test)$/.test(domain)) return fail(400, 'Hãy nhập địa chỉ email có thể nhận thư.');
  const resolver = new Resolver({ timeout: 1800, tries: 2 });
  try {
    const rows = await resolver.resolveMx(domain);
    if (rows.some(row => row.exchange && row.exchange !== '.')) return;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOTFOUND' && code !== 'ENODATA') return fail(503, 'Chưa kiểm tra được tên miền email. Hãy thử lại sau.');
  }
  return fail(400, 'Tên miền email không nhận thư. Hãy kiểm tra lại địa chỉ.');
}

export type ResetMailer = { secret: string; send: (to: string, code: string) => Promise<void> };

export function gmailMailer(): ResetMailer | undefined {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  if (!user || !pass) return;
  const smtp = createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
  });
  return {
    secret: pass,
    async send(to, code) {
      await smtp.sendMail({
        from: { name: 'EduShare', address: user }, to: { name: '', address: to },
        subject: 'Mã đặt lại mật khẩu EduShare',
        text: 'Mã OTP của bạn là ' + code + '. Mã có hiệu lực trong 5 phút và chỉ dùng một lần.\n\n' +
          'Không chia sẻ mã với bất kỳ ai. Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua email này.',
      });
    },
  };
}
