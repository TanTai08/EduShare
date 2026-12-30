// Hiển thị tiến độ giao nhận tài liệu theo trạng thái giao dịch.
import { palette } from '../../palette';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Typography';
import type { Deal } from '../../models';

const stages = ['Thương lượng', 'Chốt lịch hẹn', 'Quét QR nhận', 'Đánh giá'];
export function HandoffProgress({ deal }: { deal?: Deal }) {
  const step = !deal ? 0 : deal.status === 'completed' ? 3 : deal.status === 'scheduled' || deal.status === 'waiting' ? 2 : 1;
  return <View style={s.row}>{stages.map((label, index) => <View key={label} style={s.stage}>
    <View style={[s.track, index <= step && s.done, index === step && s.current]} />
    <Text style={[s.label, index <= step && s.emphasis]}>{index + 1}. {label}</Text>
  </View>)}</View>;
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  stage: { flex: 1, minWidth: 0, gap: 4 },
  track: { height: 5, borderRadius: 4, backgroundColor: palette.line },
  done: { backgroundColor: palette.primary },
  current: { backgroundColor: palette.primary },
  label: { fontSize: 10, lineHeight: 14, color: palette.muted },
  emphasis: { color: palette.ink, fontWeight: '800' },
});
