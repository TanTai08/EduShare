// Lắng nghe sự kiện Socket.IO để cập nhật dữ liệu theo thời gian thực.
import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { endpoint } from '../../../services/api';

export function useRealtime(token: string, handle: (event: 'chat:changed' | 'deal:changed') => void) {
  const [connected, setConnected] = useState(false);
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(() => {
    if (!token || !endpoint) return;
    const url = new URL(endpoint, typeof location === 'undefined' ? undefined : location.origin);
    const socket = io(url.origin, { path: url.pathname.replace(/\/$/, '') + '/socket.io', auth: { token } });
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('chat:changed', () => latest.current('chat:changed'));
    socket.on('deal:changed', () => latest.current('deal:changed'));
    return () => { socket.disconnect(); };
  }, [token]);
  return connected;
}
