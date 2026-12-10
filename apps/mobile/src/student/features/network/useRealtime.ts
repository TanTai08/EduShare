import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { endpoint } from '../../../services/api';

export function useRealtime(token: string, handle: (event: 'chat:changed' | 'deal:changed') => void) {
  const latest = useRef(handle);
  latest.current = handle;
  useEffect(() => {
    if (!token || !endpoint) return;
    const url = new URL(endpoint, typeof location === 'undefined' ? undefined : location.origin);
    const socket = io(url.origin, { path: url.pathname.replace(/\/$/, '') + '/socket.io', auth: { token } });
    socket.on('chat:changed', () => latest.current('chat:changed'));
    socket.on('deal:changed', () => latest.current('deal:changed'));
    return () => { socket.disconnect(); };
  }, [token]);
}
