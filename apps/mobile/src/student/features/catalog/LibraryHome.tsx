import { MobileListing } from './MobileShelf';
import { PriceBadge } from './CollectionRows';
import { BookCover } from '../../ui';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { listingLabels, type Listing } from '../../../../../../packages/contracts';
import { WebButton, palette } from '../../Workspace';
import type { LibraryData } from '../../models';

function listingCardBasis(width: number) {
  return width >= 1360 ? '23.8%' : width >= 1170 ? '32%' : '48.5%';
}
function ListingCard({ item, onOpen, size, label }: { item: Listing; onOpen: () => void; size: ReturnType<typeof listingCardBasis>; label?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label || item.title} onPress={onOpen}
    style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => [s.card, { flexBasis: size }, hovered && s.cardHover, pressed && s.pressed]}>
    <View style={s.cardArt}><BookCover doc={item} grid /></View>
    <View style={s.cardBody}>
      {(item.cover || item.category) && <Text numberOfLines={1} style={s.cardCategory}>{item.cover ? item.category : listingLabels[item.type]}</Text>}
      <Text numberOfLines={2} style={s.cardTitle}>{item.title}</Text>
      <View style={s.owner}>
        {item.owner?.avatar ? <Image source={{ uri: item.owner.avatar }} style={s.avatar} /> : <View style={s.avatar}>
          <Text style={s.avatarText}>{item.owner?.name?.trim().slice(0, 1).toUpperCase() || '?'}</Text>
        </View>}
        <View style={s.flex}><Text numberOfLines={1} style={s.ownerName}>{item.owner?.name || 'Người đăng'}</Text>
          {!!item.owner?.school && <Text numberOfLines={1} style={s.hint}>{item.owner.school}</Text>}</View>
      </View>
      <View style={s.cardFoot}><PriceBadge item={item} />
        <Ionicons name="arrow-forward" size={17} color={palette.navy} /></View>
    </View>
  </Pressable>;
}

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
  const size = listingCardBasis(width);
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
      <View style={s.cards}>{recent.map(item => <ListingCard key={item.id} item={item} label={'Mở lại ' + item.title} size={size} onOpen={() => onOpen(item)} />)}</View>
    </>}
    {rows.length ? <>
      {!!recent.length && <Text accessibilityRole="header" style={s.sectionTitle}>Tất cả tài liệu</Text>}
      {mobile ? <View style={s.mobileGrid}>{rows.map(item =>
        <MobileListing key={item.id} item={item} saved={data.saved.includes(item.id)} busy={busy}
          outside={item.type !== 'digital' && !!item.owner?.region && item.owner.region !== viewerRegion}
          onOpen={() => onOpen(item)} onSave={() => onSave(item)} />)}
      </View> : <View style={s.cards}>{rows.map(item => <ListingCard key={item.id} item={item} size={size} onOpen={() => onOpen(item)} />)}</View>}
    </> : <View style={s.empty}><Ionicons name="bookmark-outline" size={26} color={palette.muted} />
      <Text style={s.bold}>{query.trim() ? 'Không tìm thấy tài liệu phù hợp' : 'Chưa có tài liệu trong mục này'}</Text>
      {query.trim() ? <WebButton title="Xóa từ khóa" onPress={() => change('')} /> :
        <WebButton title="Khám phá tài liệu" onPress={onBrowse} />}</View>}
  </>;
}

const s = StyleSheet.create({
  mobileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  librarySearch: { minHeight: 37, paddingHorizontal: 12, minWidth: 166, flexGrow: 1, borderRadius: 9, backgroundColor: 'white', borderColor: palette.line, borderWidth: 1, color: palette.ink },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.84 },
  active: { backgroundColor: palette.tab, borderColor: palette.tabBorder },
  bold: { color: palette.ink, fontSize: 13, fontWeight: '600' },
  hint: { color: palette.muted, fontSize: 12, lineHeight: 17 },
  categoryButton: { minHeight: 37, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11,
    backgroundColor: 'white', borderColor: palette.line, borderWidth: 1, borderRadius: 9 },
  sectionTitle: { color: palette.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.55 },
  catalogHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '1.5%', rowGap: 13 },
  card: { minWidth: 0, borderRadius: 15, overflow: 'hidden', backgroundColor: 'white', borderColor: palette.line, borderWidth: 1 },
  cardHover: { borderColor: palette.accent, shadowColor: palette.navy, shadowOpacity: 0.13, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  cardArt: { backgroundColor: palette.tint, height: 175, position: 'relative', justifyContent: 'center', overflow: 'hidden' },
  cardBody: { padding: 15, gap: 9, flex: 1 },
  cardCategory: { color: palette.muted, fontSize: 11, fontWeight: '700' },
  cardTitle: { color: palette.ink, fontSize: 14, lineHeight: 18, fontWeight: '600', minHeight: 36 },
  owner: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  ownerName: { color: palette.ink, fontSize: 12, fontWeight: '700' },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.selected },
  avatarText: { fontSize: 11, fontWeight: '600', color: palette.navy },
  cardFoot: { marginTop: 'auto', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderColor: palette.line, paddingTop: 8 },
  empty: { gap: 8, padding: 24, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, alignItems: 'center' },
});
