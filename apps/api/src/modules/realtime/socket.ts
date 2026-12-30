// Kết nối Socket.IO và gửi sự kiện thời gian thực đến người dùng.
import type { Server } from 'node:http';
import type { Request } from 'express';
import { Server as SocketServer } from 'socket.io';
import { authenticateToken } from '../../middlewares/auth.js';

const room = (id: string) => 'user:' + id;
const sessionRoom = (hash: string) => 'session:' + hash;

export function attachRealtime(server: Server) {
  const origins = (process.env.APP_ORIGINS || '').split(',').map(value => value.trim()).filter(Boolean);
  const accepts = (origin?: string) => !origin || !origins.length || origins.includes(origin);
  const socket = new SocketServer(server, {
    cors: { origin: (origin, callback) => callback(null, accepts(origin)) },
    allowRequest: (request, callback) => callback(null, accepts(request.headers.origin)),
  });
  socket.use(async (client, next) => {
    try {
      const token: unknown = client.handshake.auth.token;
      if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return next(new Error('Phiên đăng nhập không hợp lệ.'));
      const { user, hash, expires } = await authenticateToken(token);
      client.data = { userId: user.id, hash, expiry: expires.getTime() };
      next();
    } catch {
      next(new Error('Phiên đăng nhập không hợp lệ.'));
    }
  });
  socket.on('connection', client => {
    void client.join([room(client.data.userId), sessionRoom(client.data.hash)]);
    const timeout = setTimeout(() => client.disconnect(true), Math.max(0, client.data.expiry - Date.now()));
    client.once('disconnect', () => clearTimeout(timeout));
  });
  return socket;
}

export function notify(req: Request, ids: (string | null | undefined)[], event: 'chat:changed' | 'deal:changed', id: string) {
  const socket: SocketServer | undefined = req.app.locals.socket;
  if (!socket) return;
  for (const user of new Set(ids)) if (user) socket.to(room(user)).emit(event, id);
}

export function disconnectRealtime(req: Request, target: { tokenHash: string } | { userId: string }) {
  const socket: SocketServer | undefined = req.app.locals.socket;
  socket?.in('tokenHash' in target ? sessionRoom(target.tokenHash) : room(target.userId)).disconnectSockets(true);
}
