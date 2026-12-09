import { createServer } from 'node:http';
import { attachRealtime } from './modules/realtime/socket.js';
import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';

const uri = process.env.MONGODB_URI;
const connection = connectDatabase(uri);
if (uri) void connection.then(() => console.log('MongoDB connected.'))
  .catch((error: Error) => console.error(error.message));

const app = createApp();
const server = createServer(app);
app.locals.socket = attachRealtime(server);
server.listen(Number(process.env.PORT || 4000), '0.0.0.0', () => console.log('EduShare API ready.'));
