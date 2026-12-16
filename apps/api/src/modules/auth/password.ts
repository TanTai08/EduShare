import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
export async function hashPassword(value: string) {
  const salt = randomBytes(16).toString('hex');
  const digest = await derive(value, salt, 64) as Buffer;
  return salt + ':' + digest.toString('hex');
}
