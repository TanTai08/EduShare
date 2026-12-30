// Khởi động API, kết nối MongoDB, bật Socket.IO và xử lý tác vụ nền.
import { startWorker } from './modules/moderation/worker.js';
import { expireRequests, reconcileRemovedDeals } from './modules/deals/service.js';
import { createServer } from 'node:http';
import { attachRealtime } from './modules/realtime/socket.js';
import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';

const uri = process.env.MONGODB_URI;
const connection = connectDatabase(uri);
if (uri) void connection.then(() => {
  console.log('MongoDB connected.');
  startWorker();
  void reconcileRemovedDeals().catch(() => console.warn('Chưa đối soát được giao dịch của bài đã gỡ.'));
  const sweep = async () => {
    try { await expireRequests(); }
    catch { console.warn('Chưa kiểm tra được lịch quá hạn.'); }
    finally { setTimeout(sweep, 60000).unref(); }
  };
  void sweep();
})
  .catch((error: Error) => console.error(error.message));

const app = createApp();
const server = createServer(app);
app.locals.socket = attachRealtime(server);
server.listen(Number(process.env.PORT || 4000), '0.0.0.0', () => console.log('EduShare API ready.'));
