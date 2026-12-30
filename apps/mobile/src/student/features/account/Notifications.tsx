// Hiển thị danh sách thông báo của sinh viên.
import { Pressable, View } from 'react-native';
import { Text } from '../../../components/Typography';
import { status, type Deal, type ModerationNotice } from '../../models';
import { styles } from '../../styles';
import { timeNotice } from '../deals/DealsScreen';

const success = { color: '#166534', backgroundColor: '#DCFCE7' };
const pending = { color: '#754C00', backgroundColor: '#FFEB99' };
const cancelled = { color: '#B42318', backgroundColor: '#FEE4E2' };

function headingStyle(state: string) {
  if (['approved', 'scheduled', 'completed'].includes(state)) return success;
  if (['requested', 'waiting', 'pending', 'revision'].includes(state)) return pending;
  if (['cancelled', 'rejected', 'removed', 'remove'].includes(state)) return cancelled;
}

export function Notifications({seen, mark, notices, deals, onPost, onDeal}: {
  seen: string[]; mark: (ids: string[]) => void; notices: ModerationNotice[]; deals: Deal[]; onPost: (id:string) => void; onDeal: (id:string) => void;
}) {
  const rows = [
    ...notices.map(n => ({
      tone: headingStyle(n.action), id: n.id, date: n.createdAt, heading: status[n.action] || n.action, title: n.title, note: n.note,
      open: () => n.documentId && onPost(n.documentId),
    })),
    ...deals.map(d => ({
      tone: headingStyle(d.status),
      id: d._id + ':' + (d.updatedAt ?? ''), date: d.updatedAt || '', heading: d.cancellationReason || timeNotice(d) || status[d.status],
      title: d.document?.title || 'Tài liệu', note: [d.counterparty?.name, d.time].filter(Boolean).join(' · '),
      open: () => onDeal(d._id),
    })),
  ].sort((a,b) => b.date.localeCompare(a.date));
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
      <View style={row.tone && { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 10,
        paddingVertical: 5, borderRadius: 10, backgroundColor: row.tone.backgroundColor }}>
        <Text style={[styles.bold, row.tone && { color: row.tone.color }]}>
          {!seen.includes(row.id) && '●  '}{row.heading}
        </Text>
      </View>
      <Text documentTitle style={styles.body}>{row.title}</Text>
      {!!row.note && <Text style={styles.body}>{row.note}</Text>}
      {!!row.date && <Text style={styles.small}>{new Date(row.date).toLocaleString('vi-VN')}</Text>}
    </Pressable>)}
  </>;
}
