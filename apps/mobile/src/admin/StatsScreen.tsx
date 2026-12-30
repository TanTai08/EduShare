// Trình bày biểu đồ và số liệu thống kê theo thời gian.
import {PeriodSelect} from './PeriodSelect';
import type {Period} from './dateSelection';
import { memberChart } from './memberChart';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '../components/Typography';
import { type Stats,date,number } from './models';
import { Action,Chart,Empty,MetricGrid,Panel,s } from './ui';
import { layout } from './layout';
import { headings } from './navigation';
import { heading,keyValue,renderResult,type Resource } from './screenParts';

const change = (count: number, previous: number) => previous ? new Intl.NumberFormat('vi-VN', { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 1 }).format((count - previous) / previous) : count ? 'Mới trong kỳ' : '0%';

export function StatsScreen({ stats, busy, desktop, columns, period, setPeriod, statsExport, update }: {
  stats: Resource<Stats>; busy: boolean; desktop: boolean; columns: boolean; period: Period; setPeriod: (v:Period) => void;
  statsExport: (data: Stats) => void; update: () => void;
}) {
  const result = <T,>(resource: Resource<T>, render: (value: T) => ReactNode) => renderResult(resource, render, update);
  return <>
    {heading('Thống kê', headings.stats.subtitle, stats.data && <Action label="Xuất báo cáo" kind="strong" icon="download-outline" disabled={busy} onPress={() => statsExport(stats.data!)} />)}
    <PeriodSelect value={period} change={setPeriod} allowAll={false}/>
    {result(stats, value => <>
      {!period.from && <Text style={s.muted}>{date(value.from)} – {date(new Date(new Date(value.to).getTime() - 1).toISOString())}</Text>}
      <MetricGrid wide={desktop} items={[
        { icon: 'people-outline', title: 'Thành viên mới', value: value.members.count, hint: change(value.members.count, value.members.previous) },
        { icon: 'documents-outline', title: 'Tài liệu đã duyệt', value: value.posts.count, hint: change(value.posts.count, value.posts.previous) },
        { icon: 'eye-outline', title: 'Lượt mở tài liệu', value: value.opens.count, hint: change(value.opens.count, value.opens.previous) },
        { icon: 'shield-checkmark-outline', title: 'Báo cáo đã xử lý', value: value.resolved.count, hint: change(value.resolved.count, value.resolved.previous) },
      ]} />
      <View style={[layout.split, columns && layout.splitRow]}>
        <View style={columns && { flex: 1.5 }}><Panel title="Tăng trưởng thành viên" subtitle={number(value.members.count) + ' thành viên mới trong kỳ' + (value.timeline.length > (desktop?31:14) ? ' · Mỗi cột tối đa '+Math.ceil(value.timeline.length/(desktop?12:5))+' ngày, từ ngày ghi bên dưới' : '')}><Chart rows={memberChart(value.timeline, desktop)} /></Panel></View>
        <View style={columns && s.flex}><Panel title="Tài liệu theo danh mục">
          {value.categories.length ? value.categories.map(category => <View key={category.name} style={s.stack}>
            {keyValue(category.name, number(category.count) + ' bài')}
            <View style={layout.progressTrack}><View style={[layout.progressBar, { width: `${100 * category.count / (value.posts.count || 1)}%` }]} /></View>
          </View>) : <Empty label="Chưa có tài liệu được duyệt trong kỳ này." />}
        </Panel></View>
      </View>
      <View style={[layout.split, columns && layout.splitRow]}>
        <View style={columns && s.flex}><Panel title="Chất lượng kiểm duyệt">
          {keyValue('Duyệt ngay lần đầu', value.firstApproval == null ? '—' : new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 }).format(value.firstApproval))}
          {keyValue('Thời gian xử lý trung bình', value.averageHours == null ? '—' : number(Math.round(value.averageHours * 10) / 10) + ' giờ')}
        </Panel></View>
      </View>
    </>)}
  </>;
}
