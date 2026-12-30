// Băm mật khẩu bằng scrypt và kiểm tra mật khẩu khi đăng nhập.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
export async function hashPassword(value: string) {
  const salt = randomBytes(16).toString('hex');
  const digest = await derive(value, salt, 64) as Buffer;
  return salt + ':' + digest.toString('hex');
}

export async function matchesPassword(value: string, stored?: string | null) {
  const [salt, expected] = (stored || '').split(':');
  if (!salt || !expected || !/^[a-f0-9]{128}$/i.test(expected)) return false;
  return timingSafeEqual(Buffer.from(expected, 'hex'), await derive(value, salt, 64) as Buffer);
}
