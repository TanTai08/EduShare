import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../../../components/Typography';
import { status, type Deal, type ModerationNotice } from '../../models';
import { styles } from '../../styles';
import { timeNotice } from '../deals/DealsScreen';

export function Notifications({viewer, notices, deals, onPost, onDeal}: {
  viewer: string; notices: ModerationNotice[]; deals: Deal[]; onPost: (id:string) => void; onDeal: (id:string) => void;
}) {
  const key = 'edushare:seen:' + viewer;
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(key).then(value => {
      const ids = JSON.parse(value || '[]');
      if (active && Array.isArray(ids)) setSeen(prev => [...new Set([...ids, ...prev])]);
    }).catch(() => {});
    return () => { active = false; };
  }, [key]);
  const rows = [
    ...notices.map(n => ({
      id: n.id, date: n.createdAt, heading: status[n.action] || n.action, title: n.title, note: n.note,
      open: () => n.documentId && onPost(n.documentId),
    })),
    ...deals.map(d => ({
      id: d._id + ':' + d.updatedAt, date: d.updatedAt || '', heading: d.cancellationReason || timeNotice(d) || status[d.status],
      title: d.document?.title || 'Tài liệu', note: [d.counterparty?.name, d.time].filter(Boolean).join(' · '),
      open: () => onDeal(d._id),
    })),
  ].sort((a,b) => b.date.localeCompare(a.date));
  function mark(ids: string[]) {
    const next = [...new Set([...ids,...seen])].slice(0,300);
    setSeen(next);
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  }
  if (!rows.length) return <Text>Chưa có thông báo.</Text>;
  const unread = rows.filter(row => !seen.includes(row.id));
  return <>
    {!!unread.length && <View style={{alignItems:'flex-end'}}>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => mark(rows.map(row => row.id))}>
        <Text style={styles.price}>Đánh dấu đã đọc ({unread.length})</Text>
      </Pressable>
    </View>}
    {rows.map(row => <Pressable key={row.id} accessibilityRole="button" style={styles.panel}
      onPress={() => { mark([row.id]); row.open(); }}>
      <Text style={styles.bold}>{!seen.includes(row.id) && '●  '}{row.heading}</Text>
      <Text documentTitle style={styles.body}>{row.title}</Text>
      {!!row.note && <Text style={styles.body}>{row.note}</Text>}
      {!!row.date && <Text style={styles.small}>{new Date(row.date).toLocaleString('vi-VN')}</Text>}
    </Pressable>)}
  </>;
}
