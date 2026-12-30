// Tập hợp các thành phần bố cục dùng chung giữa các màn hình quản trị.
import { PanelGradient } from '../student/ui';
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '../components/Typography';
import { labels } from './models';
import { Action, Icon, Panel, colors, s } from './ui';
import { layout } from './layout';

export const options = (keys: string[]) => keys.map(key => ({ key, label: labels[key] || key || 'Tất cả' }));
export const reportLabel = (status: string) => status === 'pending' ? 'open' : status;
export type Resource<T> = { data?: T; error?: string };

export function tableHead(fields: string[]) {
  return <View style={layout.tableHeading}>{fields.map((value, i) => <Text key={value} style={[s.label, { flex: i === 0 ? 2 : 1 }]}>{value}</Text>)}</View>;
}
export function heading(title: string, subtitle?: string, action?: ReactNode, documentTitle = false) {
  return <PageHeading documentTitle={documentTitle} title={title} subtitle={subtitle} action={action} />;
}

const section: Record<string, string> = {
  'Cộng đồng theo trường': 'Thống kê',
  'Tổng quan': 'Không gian quản trị', 'Kiểm duyệt AI': 'Kiểm duyệt học liệu',
  'Duyệt bài đăng': 'Quản lý học liệu', 'Báo cáo vi phạm': 'An toàn cộng đồng',
  'Người dùng': 'Quản lý cộng đồng', 'Hồ sơ thành viên': 'Người dùng', 'Hồ sơ công khai': 'Người dùng',
  'Giao dịch': 'Trao đổi học liệu', 'EduPoints': 'Quản lý điểm thưởng', 'Thống kê': 'Hoạt động cộng đồng',
  'Cấu hình AI': 'Quy tắc kiểm duyệt', 'Cài đặt hệ thống': 'Quản trị hệ thống',
};
const banner = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16 },
  kicker: { textTransform: 'uppercase', letterSpacing: 1.3, fontWeight: '800', fontSize: 10, color: colors.bannerText },
  circle: { position: 'absolute', width: 210, height: 210, borderRadius: 105, borderWidth: 1,
    borderColor: '#1C1C1C1C', top: -54, right: '16%' },
});
function PageHeading({title, subtitle, action, documentTitle}: {documentTitle: boolean; title: string; subtitle?: string; action?: ReactNode}) {
  const wide = useWindowDimensions().width >= 900;
  return <View style={[s.between, banner.frame, !wide && {paddingHorizontal: 12, paddingVertical: 12}]}>
    <PanelGradient from={colors.bannerStart} to={colors.bannerEnd} />
    {wide && <>
      <View pointerEvents="none" style={banner.circle} />
      <View pointerEvents="none" style={[banner.circle, {transform: [{scale: 0.84}]}]} />
    </>}
    <View style={[s.flex, {gap: 4}]}>
      {wide && <Text style={banner.kicker}>{section[title] || 'Chi tiết'}</Text>}
      <Text documentTitle={documentTitle} accessibilityRole="header" style={[s.title,!wide && {fontSize:22, lineHeight:29}]}>{title}</Text>
      {!!subtitle && <Text style={[s.muted,{color:colors.bannerText}]}>{subtitle}</Text>}
    </View>{action}
  </View>;
}
export function keyValue(key: string, value?: string) {
  return <View style={s.between}><Text style={s.muted}>{key}</Text><Text style={[s.bold, { flexShrink: 1 }]}>{value || '—'}</Text></View>;
}
export function check(label: string, isSelected: boolean, onPress: () => void) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: isSelected }} accessibilityLabel={label} onPress={onPress} style={s.row}>
    <Icon name={isSelected ? 'checkbox' : 'square-outline'} size={21} />{label && <Text style={[s.body, { flexShrink: 1 }]}>{label}</Text>}
  </Pressable>;
}
export function renderResult<T>(resource: Resource<T>, render: (value: T) => ReactNode, update: () => void) {
  if (resource.error) return <Panel><Text style={s.body}>{resource.error}</Text><Action label="Thử lại" onPress={update} /></Panel>;
  if (!resource.data) return <ActivityIndicator accessibilityLabel="Đang tải" color={colors.navy} style={{ marginVertical: 16 }} />;
  return render(resource.data);
}
