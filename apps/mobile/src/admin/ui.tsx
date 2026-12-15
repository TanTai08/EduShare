import { palette } from '../components/workspacePalette';
import type { ComponentProps, ReactNode } from 'react';
import { Image, ScrollView, useWindowDimensions, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LabeledField, TextButton } from '../components/FormControls';
import { labels, number, type Post, type Stats } from './models';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const colors = {
  ...palette, bg: palette.canvas, white: palette.surface, green: palette.primary,
  mint: palette.yellow, yellow: '#55B58B', pale: '#fff3de', blue: '#edf6f3',
  red: '#ad3d36', pink: '#fce9e7',
};
export function Icon({ name, size = 19, color = colors.navy }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}
export function Action({ label, onPress, icon, kind = 'plain', disabled = false }: {
  label: string; onPress: () => void; icon?: IconName; kind?: 'plain' | 'strong' | 'danger' | 'text' | 'destructive'; disabled?: boolean;
}) {
  const {width} = useWindowDimensions();
  if ((Platform.OS !== 'web' || width < 900) && (icon === 'download-outline' || (label === 'Cập nhật' && icon === 'refresh'))) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={[s.action,{width:44, paddingHorizontal:0, opacity: disabled ? 0.45 : 1}]}><Icon name={icon} color={colors.green}/></Pressable>;
  }
  return <TextButton label={label} accessibilityLabel={label} disabled={disabled} onPress={onPress}
    leading={icon && <Icon name={icon} size={16} color={kind === 'danger' ? colors.red : kind === 'strong' ? colors.white : colors.navy} />}
    labelStyle={[s.actionText, (kind === 'strong' || kind === 'destructive') && { color: colors.white }, kind === 'danger' && { color: colors.red }]}
    style={({ pressed }) => [
      s.action, kind === 'destructive' && { backgroundColor: colors.red, borderColor: colors.red }, kind === 'strong' && s.strong, kind === 'danger' && s.danger, kind === 'text' && s.textAction,
      (disabled || pressed) && { opacity: disabled ? 0.45 : 0.72 },
    ]} />;
}
export function Panel({ children, title, subtitle, action, stretch }: { stretch?: boolean; children: ReactNode; title?: string; subtitle?: string; action?: ReactNode }) {
  return <View style={[s.panel, stretch && { flexGrow: 1 }]}>
    {!!title && <View style={s.between}><View style={s.flex}><Text accessibilityRole="header" style={s.h2}>{title}</Text>
      {!!subtitle && <Text style={s.muted}>{subtitle}</Text>}</View>{action}</View>}
    {children}
  </View>;
}
export function Pill({ value }: { value: string }) {
  const green = ['active', 'approved', 'resolved'].includes(value);
  const red = ['rejected', 'locked', 'high', 'removed'].includes(value);
  const yellow = ['pending', 'open', 'restricted', 'revision'].includes(value);
  return <View style={[s.pill, { backgroundColor: green ? colors.mint : red ? colors.pink : yellow ? colors.pale : colors.blue }]}>
    <Text style={{ color: green ? colors.green : red ? colors.red : yellow ? '#805b08' : colors.navy, fontSize: 11, fontWeight: '700' }}>{labels[value] || value}</Text>
  </View>;
}
export function Avatar({ person, size = 34 }: { person?: { avatar?: string; name?: string } | null; size?: number }) {
  const style = [s.avatar, { width: size, height: size, borderRadius: size / 2 }];
  const letters = (person?.name || '').trim().split(/\s+/).slice(-2).map(word => word[0] || '').join('');
  return person?.avatar ? <Image source={{ uri: person.avatar }} style={style} accessibilityLabel={'Ảnh đại diện ' + person.name} /> :
    <View style={style}><Text style={[s.bold, { fontSize: size > 40 ? 18 : 11 }]}>{letters || '?'}</Text></View>;
}
export function Cover({ post, large = false, card = false }: { card?:boolean; post: Pick<Post,'title'|'type'|'cover'>; large?: boolean }) {
  const style = [s.thumb, card && {width:60,height:82}, large && s.bigThumb];
  if (post.cover) return <Image source={{ uri: post.cover }} style={style} accessibilityLabel={'Ảnh bìa ' + post.title} resizeMode={large || card ? 'contain' : 'cover'} />;
  return <View style={style}>
    <Icon name={post.type === 'digital' ? 'document-text-outline' : 'book-outline'} size={large ? 46 : 18} color={colors.navy} />
    <Text style={large ? s.previewTitle : s.thumbText}>{large ? post.title : post.type === 'digital' ? 'PDF' : 'BẢN IN'}</Text>
  </View>;
}
export function Search({ value, onChange, placeholder, onSubmit }: { value: string; onChange: (text: string) => void; placeholder: string; onSubmit?: () => void }) {
  return <View style={s.search}><Icon name="search-outline" size={17} /><TextInput value={value} onChangeText={onChange}
    accessibilityLabel={placeholder} placeholder={placeholder} placeholderTextColor={colors.muted} maxLength={130}
    returnKeyType="search" onSubmitEditing={onSubmit} style={s.searchInput} /></View>;
}
export function Field({ label, value, onChange, multiline, secret }: { label: string; value: string; onChange: (text: string) => void; multiline?: boolean; secret?: boolean }) {
  return <LabeledField label={label} labelStyle={s.bold} fieldStyle={s.field}
    placeholderTextColor={colors.muted} value={value} onChangeText={onChange} multiline={multiline} secureTextEntry={secret}
    autoCapitalize={secret ? 'none' : 'sentences'} style={[s.input, multiline && s.multiline]} />;
}
export function Choices({ options, selected, choose, horizontal }: { horizontal?: boolean; options: { key: string; label: string }[]; selected: string; choose: (key: string) => void }) {
  const items = options.map(({ key, label }) => <Pressable key={key} accessibilityRole="button"
    accessibilityState={{ selected: key === selected }} onPress={() => choose(key)} style={[s.choice, horizontal && {minHeight:44,paddingHorizontal:7}, key === selected && s.choiceActive]}>
    <Text style={[s.choiceText, key === selected && s.choiceTextActive]}>{label}</Text></Pressable>);
  return horizontal ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0}}>{items}</ScrollView> : <View style={s.wrap}>{items}</View>;
}
export function MetricGrid({ items, wide, highlight=0 }: { highlight?: number; items: { title: string; value: string | number; hint?: string; icon?: IconName }[]; wide: boolean }) {
  if (!wide) {
    const triple = items.length === 3;
    return <View style={[s.metricGrid,{gap:8}]}>{items.map(({title,icon,value,hint},i)=>{
      const active = i === highlight && !triple;
      const color = active ? colors.white : colors.navy;
      return <View key={title} style={[s.metric,{flexBasis:triple?'29%':'46%',minHeight:72,padding:10,gap:3,justifyContent:'center',backgroundColor:active?colors.navy:colors.white}]}>
        <View style={[s.row,{gap:6}]}>
          {icon && !triple && <Icon name={icon} color={color} size={17}/>}
          <Text style={[s.flex,{fontSize:12,color}]}>{title}</Text>
        </View>
        <Text style={[s.metricValue,{fontSize:23,color}]}>{typeof value==='number'?number(value):value}</Text>
        {!!hint && <Text style={[s.hint,active && {color:colors.mint}]}>{hint}</Text>}
      </View>
    })}</View>;
  }
  return <View style={[s.metricGrid, wide && s.metricWide]}>{items.map(({ title, value, hint, icon }, index) => <View key={title} style={[s.metric, index===highlight && { backgroundColor: colors.navy }, wide && { flexBasis: 0 }]}>
    <View style={s.between}><Text style={[s.muted, s.flex, index===highlight && { color: colors.mint }]}>{title}</Text>{icon && <View style={[s.metricIcon, icon === 'warning-outline' && { backgroundColor: colors.pink }, icon === 'time-outline' && { backgroundColor: colors.pale }]}>
      <Icon name={icon} size={17} color={icon === 'warning-outline' ? colors.red : icon === 'time-outline' ? '#895100' : colors.navy} /></View>}</View>
    <Text style={[s.metricValue, index===highlight && { color: colors.white }]}>{typeof value === 'number' ? number(value) : value}</Text>
    {!!hint && <Text style={[s.hint, index===highlight && { color: colors.mint }]}>{hint}</Text>}
  </View>)}</View>;
}
export function Chart({ rows, both }: { rows: Stats['timeline']; both?: boolean }) {
  const {width} = useWindowDimensions();
  const splitLabels = rows.length === 14 && (width < 900 || Platform.OS !== 'web');
  const max = Math.max(1, ...rows.flatMap(row => both ? [row.members, row.posts] : [row.members]));
  return <>
    <View style={s.wrap}>{both && <Text style={s.muted}><Text style={{color: colors.navy}}>●</Text> Thành viên</Text>}<Text style={s.legend}><Text style={{color: colors.yellow}}>●</Text>{both ? ' Tài liệu đã duyệt' : ' Thành viên mới'}</Text></View>
    <View style={s.chart}>
      <View pointerEvents="none" style={s.chartLines}>{[0, 1, 2, 3].map(n => <View key={n} style={s.chartLine} />)}</View>
      {rows.map((row, i) => <View key={row.date} style={s.chartColumn} accessible
        accessibilityLabel={row.date + (row.until && row.until !== row.date ? ' đến ' + row.until : '') + ', ' + row.members + ' thành viên' + (both ? ', ' + row.posts + ' tài liệu' : '')}>
        <View style={s.bars}>
          <View style={[s.bar, { height: row.members ? Math.max(2, row.members / max * 95) : 0, backgroundColor: both ? colors.navy : colors.yellow }]}>
            {rows.length <= 7 && row.members > 0 && <Text style={s.barValue}>{row.members}</Text>}
          </View>
          {both && <View style={[s.bar, { height: row.posts ? Math.max(2, row.posts / max * 95) : 0, backgroundColor: colors.yellow }]}>
            {rows.length <= 7 && row.posts > 0 && <Text style={s.barValue}>{row.posts}</Text>}
          </View>}
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit style={s.chartDate}>{!splitLabels && (rows.length <= 7 || i % 7 === 0 || i === rows.length - 1) ? row.date.slice(8) + '/' + row.date.slice(5, 7) : ''}</Text>
      </View>)}
      {splitLabels && <View style={[s.between,{position:'absolute',bottom:0,left:0,right:0}]}>
        {[0,7,13].map(i=><Text key={i} style={[s.chartDate,{fontSize:11}]}>{rows[i].date.slice(8)+'/'+rows[i].date.slice(5,7)}</Text>)}
      </View>}
    </View>
  </>;
}
export function Pagination({ page, total, limit, go }: { page: number; total: number; limit: number; go: (n: number) => void }) {
  const first = (page - 1) * limit + 1;
  return <View style={s.between}><Text style={s.muted}>{total ? first + '–' + Math.min(page * limit, total) + ' trong ' + number(total) : '0 kết quả'}</Text>
    <View style={s.wrap}>
      <Action label="Trước" icon="chevron-back" disabled={page <= 1} onPress={() => go(page - 1)} />
      <Action label="Sau" icon="chevron-forward" disabled={page * limit >= total} onPress={() => go(page + 1)} />
    </View>
  </View>;
}
export function Empty({ label }: { label: string }) {
  return <View style={s.empty}><Icon name="folder-open-outline" size={25} /><Text style={s.muted}>{label}</Text></View>;
}
export const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  stack: { gap: 12 },
  title: { fontSize: 28, color: colors.ink, fontWeight: '800', letterSpacing: -0.65 },
  h2: { fontSize: 17, fontWeight: '800', color: colors.ink },
  bold: { fontSize: 14, fontWeight: '700', color: colors.ink },
  muted: { fontSize: 12, color: colors.muted, lineHeight: 18 },
  body: { fontSize: 14, color: colors.navy, lineHeight: 21 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.9, color: colors.muted },
  panel: { boxShadow: '0 3px 12px rgba(15,61,46,0.05)', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 16, gap: 14, minWidth: 0 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 39, gap: 6,
    borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 8 },
  strong: { backgroundColor: colors.green, borderColor: colors.green },
  danger: { backgroundColor: colors.pink, borderColor: colors.pink },
  textAction: { backgroundColor: 'transparent', borderColor: 'transparent', paddingHorizontal: 4 },
  actionText: { fontSize: 13, color: colors.navy, fontWeight: '700' },
  avatar: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue },
  thumb: { width: 38, height: 48, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue, gap: 2 },
  thumbText: { fontSize: 7, fontWeight: '800', color: colors.navy },
  bigThumb: { width: '100%', height: 390, backgroundColor: colors.bg, gap: 14, padding: 22, borderRadius: 12 },
  previewTitle: { color: colors.navy, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  pill: { alignSelf: 'flex-start', borderRadius: 16, paddingHorizontal: 8, paddingVertical: 5 },
  search: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 42, borderWidth: 1, borderColor: colors.line,
    borderRadius: 9, backgroundColor: colors.search, paddingHorizontal: 11 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13, minHeight: 40, color: colors.ink },
  field: { gap: 5 },
  input: { fontSize: 14, borderWidth: 1, minHeight: 42, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 11, color: colors.ink },
  multiline: { minHeight: 78, paddingVertical: 10, textAlignVertical: 'top' },
  choice: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 9, borderBottomWidth: 3, borderColor: 'transparent' },
  choiceActive: { borderColor: colors.green },
  choiceText: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  choiceTextActive: { color: colors.railActive, fontWeight: '800' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricWide: { flexWrap: 'nowrap' },
  metric: { flexBasis: '46%', flexGrow: 1, borderRadius: 12, borderWidth: 1, borderColor: colors.line, gap: 5, padding: 15, backgroundColor: colors.white, minHeight: 106 },
  metricValue: { color: colors.navy, fontSize: 29, fontWeight: '800' },
  metricIcon: { padding: 6, borderRadius: 7, backgroundColor: colors.mint },
  hint: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  legend: { color: colors.green, fontSize: 12 },
  chart: { flexDirection: 'row', position: 'relative', height: 126, alignItems: 'flex-end', gap: 3 },
  chartColumn: { flex: 1, minWidth: 0, alignItems: 'center', gap: 5 },
  bars: { flexDirection: 'row', width: '84%', height: 101, alignItems: 'flex-end', justifyContent: 'center', gap: 3 },
  barValue: { position: 'absolute', top: -15, alignSelf: 'center', color: colors.navy, fontSize: 10, fontWeight: '700' },
  bar: { flex: 1, maxWidth: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  chartDate: { minHeight: 16, color: colors.muted, fontSize: 9 },
  chartLines: { position: 'absolute', top: 6, bottom: 20, left: 0, right: 0, justifyContent: 'space-between' },
  chartLine: { height: 1, backgroundColor: colors.line },
  empty: { alignItems: 'center', gap: 8, padding: 22 },
});
