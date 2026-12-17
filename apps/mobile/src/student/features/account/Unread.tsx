import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Typography';
import type { Api } from '../../../services/api';
import type { Message } from '../../models';

export type Counts = { messages: number; notifications: number };
type Summary = { messages: number; ids: string[] };

export function useUnread(api: Api, viewer: string | undefined, page: string, peer: string, messages: Message[]) {
  const key = 'edushare:seen:' + viewer;
  const [summary, setSummary] = useState<Summary & { key: string }>();
  const [read, setRead] = useState<{ key: string; ids: string[] }>();
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const version = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!viewer) return;
    let alive = true;
    void AsyncStorage.getItem(key).then(raw => {
      const ids = JSON.parse(raw || '[]');
      if (alive && Array.isArray(ids)) setRead(prev => ({ key, ids: [...new Set([...ids, ...(prev?.key === key ? prev.ids : [])])] }));
    }).catch(() => {});
    return () => { alive = false; };
  }, [key, viewer]);
  const seen = read?.key === key ? read.ids : [];
  function mark(ids: string[]) {
    const next = [...new Set([...ids, ...seen])].slice(0, 300);
    setRead({ key, ids: next });
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  }
  const refresh = useCallback(() => {
    if (!viewer || !active) return;
    const current = ++version.current;
    void api<Summary>('/notifications/summary').then(data => {
      if (current === version.current) setSummary({ ...data, key });
    }).catch(() => {});
  }, [api, viewer, active, key]);
  useEffect(() => {
    if (!viewer || !active) return;
    refresh();
    const interval = setInterval(refresh, 30000);
    return () => { ++version.current; clearInterval(interval); };
  }, [refresh, viewer, active, page]);

  const acknowledged = useRef('');
  useEffect(() => {
    if (!viewer || !active || page !== 'chat') return;
    const last = [...messages].reverse().find(m => m.from === peer && m.unread);
    if (!last || acknowledged.current === last._id) return;
    acknowledged.current = last._id;
    void api('/chat/' + peer + '/read', 'POST', { through: last._id }).then(() => {
      if (acknowledged.current === last._id) refresh();
    }).catch(() => {
      if (acknowledged.current === last._id) acknowledged.current = '';
    });
  }, [viewer, active, page, messages, peer, api, refresh]);
  const counts = summary?.key === key ? {
    messages: summary.messages, notifications: summary.ids.filter(id => !seen.includes(id)).length,
  } : { messages: 0, notifications: 0 };
  return { counts, seen, mark, refresh };
}

export function UnreadBadge({ count, rail = false }: { count: number; rail?: boolean }) {
  if (!count) return null;
  return <View pointerEvents="none" style={[s.badge, rail && s.rail]}>
    <Text style={s.number}>{count > 99 ? '99+' : count}</Text>
  </View>;
}
const s = StyleSheet.create({
  badge: { position: 'absolute', top: 1, right: -3, minWidth: 19, height: 19, paddingHorizontal: 3,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#DB1936', borderRadius: 12, borderWidth: 1.5, borderColor: '#fff' },
  rail: { top: -9, right: -12 },
  number: { fontSize: 10, lineHeight: 14, fontWeight: '700', color: '#fff' },
});
