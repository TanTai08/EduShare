// Hiển thị thư viện tài liệu cá nhân của sinh viên.
import { ListingTile } from './MobileShelf';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import type { Listing } from '../../../../../../packages/contracts';
import { WebButton, palette } from '../../Workspace';
import type { LibraryData } from '../../models';

const libraryFilters = [
  { key: '', label: 'Tất cả' }, { key: 'saved', label: 'Đã lưu' }, { key: 'recent', label: 'Gần đây' }, { key: 'sale', label: 'Đã mua' },
  { key: 'digital', label: 'Miễn phí' }, { key: 'points', label: 'Đổi điểm' },
];
const normalize = (value: string) => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd');
export function StudentLibrary({ data, selected, choose, query, change, onOpen, onBrowse, width, onSave, busy, mobile, viewerRegion }: {
  onSave: (item: Listing) => void; busy: boolean; mobile: boolean; viewerRegion: string;
  data: LibraryData; selected: string; choose: (key: string) => void; query: string; change: (value: string) => void;
  onOpen: (row: Listing) => void; onBrowse: () => void; width: number;
}) {
  const term = normalize(query.trim());
  const source = selected === 'recent' ? data.recent.flatMap(id => data.rows.filter(row => row.id === id)) : data.rows;
  const rows = source.filter(item => {
    const match = !selected || selected === 'recent' || (selected === 'saved' ? data.saved.includes(item.id) :
      item.type === selected && (item.type === 'digital' || data.acquired.includes(item.id)));
    return match && [item.title, item.subject, item.owner?.name].some(value => normalize(value || '').includes(term));
  });
  const byId = new Map(rows.map(row => [row.id, row]));
  const recent = !selected && !term ? data.recent.flatMap(id => {
    const row = byId.get(id);
    return row ? [row] : [];
  }).slice(0, 2) : [];
  const tile = (item: Listing, label?: string) => <ListingTile key={item.id} item={item} label={label}
    desktopWidth={mobile ? undefined : width} saved={data.saved.includes(item.id)} busy={busy}
    outside={item.type !== 'digital' && !!item.owner?.region && item.owner.region !== viewerRegion}
    onOpen={() => onOpen(item)} onSave={() => onSave(item)} />;
  return <>
    <View style={s.catalogHeader}>
      {!mobile && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={{gap:8}}>
      {libraryFilters.map(item => <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected: selected === item.key }}
        onPress={() => choose(item.key)} style={[s.categoryButton, selected === item.key && s.active]}><Text style={s.bold}>{item.label}</Text></Pressable>)}
      </ScrollView>}
      <TextInput accessibilityLabel="Tìm trong thư viện" placeholder="Tìm trong thư viện…" placeholderTextColor={palette.muted}
        value={query} onChangeText={change} style={s.librarySearch} />
    </View>
    {!!recent.length && <>
      <Text accessibilityRole="header" style={s.sectionTitle}>Mở lại gần đây</Text>
      <View style={s.cards}>{recent.map(item => tile(item,'Mở lại ' + item.title))}</View>
    </>}
    {rows.length ? <>
      {!!recent.length && <Text accessibilityRole="header" style={s.sectionTitle}>Tất cả tài liệu</Text>}
      <View style={mobile ? s.mobileGrid : s.cards}>{rows.map(item => tile(item))}</View>
    </> : <View style={s.empty}><Ionicons name="bookmark-outline" size={26} color={palette.muted} />
      <Text style={s.bold}>{query.trim() ? 'Không tìm thấy tài liệu phù hợp' : 'Chưa có tài liệu trong mục này'}</Text>
      {query.trim() ? <WebButton title="Xóa từ khóa" onPress={() => change('')} /> :
        <WebButton title="Khám phá tài liệu" onPress={onBrowse} />}</View>}
  </>;
}

const s = StyleSheet.create({
  mobileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  librarySearch: { minHeight: 37, paddingHorizontal: 12, minWidth: 166, flexGrow: 1, borderRadius: 9, backgroundColor: 'white', borderColor: palette.line, borderWidth: 1, color: palette.ink },
  active: { borderBottomColor: palette.launch },
  bold: { color: palette.ink, fontSize: 13, fontWeight: '600' },
  categoryButton: {minHeight:40,justifyContent:'center',paddingHorizontal:13,borderBottomWidth:3,borderBottomColor:'transparent'},
  sectionTitle: { color: palette.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.55 },
  catalogHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '1.3%', rowGap: 13 },
  empty: { gap: 8, padding: 24, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, alignItems: 'center' },
});
