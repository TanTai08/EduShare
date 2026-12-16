import { MobileListing } from './MobileShelf';
import { PdfCover } from '../documents/PdfCover';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { listingLabels, type Listing, type ListingType } from '../../../../../../packages/contracts';
import { WebButton, palette, type Glyph } from '../../Workspace';
import { price, type LibraryData } from '../../models';

const types = {
  sale: { label: 'Mua bán', hint: 'Sách và giáo trình bản in', icon: 'bag-handle-outline', color: '#fff1bf' },
  points: { label: 'Đổi điểm', hint: 'Dùng điểm nhận bản in', icon: 'swap-horizontal-outline', color: '#e6eeff' },
  digital: { label: 'Miễn phí', hint: 'Đề thi, đề cương và PDF', icon: 'document-text-outline', color: palette.tint },
  gift: { label: 'Đã nhận', hint: 'Tài liệu được tặng', icon: 'gift-outline', color: palette.tint },
  barter: { label: 'Đã đổi sách', hint: 'Sách trao đổi trực tiếp', icon: 'repeat-outline', color: '#f1e9fc' },
} satisfies Record<ListingType, { label: string; hint: string; icon: Glyph; color: string }>;
const covers: Record<ListingType, { background: string; light: string }> = {
  sale: { background: palette.tint, light: palette.primary },
  points: { background: palette.selected, light: palette.primary },
  digital: { background: '#DFF3F6', light: '#0D7490' },
  gift: { background: palette.tint, light: palette.primary },
  barter: { background: '#F1E9FC', light: '#5C437E' },
};
function listingCardBasis(width: number) {
  return width >= 1360 ? '23.8%' : width >= 1170 ? '32%' : '48.5%';
}
function ListingCard({ item, onOpen, size, label, mobile }: { mobile: boolean; item: Listing; onOpen: () => void; size: ReturnType<typeof listingCardBasis>; label?: string }) {
  const color = mobile ? { background: palette.selected, light: palette.ink } : covers[item.type];
  const cost = price(item);
  return <Pressable accessibilityRole="button" accessibilityLabel={label || item.title} onPress={onOpen}
    style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => [s.card, { flexBasis: size }, hovered && s.cardHover, pressed && s.pressed]}>
    <View style={[s.cardArt, { backgroundColor: color.background }]}>
      {mobile && item.type === 'digital' && item.hasPdfThumbnail ? <PdfCover doc={item} frame={s.photo} /> : item.cover ? <Image source={{ uri: item.cover }} style={s.photo} resizeMode="cover" /> : <>
        <View style={[s.artRing, { borderColor: color.light }]} /><View style={[s.artRingSmall, { borderColor: color.light }]} />
        <View style={s.artCopy}><Text numberOfLines={1} style={[s.artCategory, { color: color.light }]}>{item.category}</Text>
          <Text numberOfLines={2} style={s.artTitle}>{item.title}</Text></View>
        <View style={s.artIcon}><Ionicons name={types[item.type].icon} size={25} color={color.light} /></View>
      </>}
    </View>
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
      <View style={s.cardFoot}><Text style={[s.cost, item.type === 'digital' && s.free]}>{cost}</Text>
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
      <View style={s.cards}>{recent.map(item => <ListingCard mobile={width < 900} key={item.id} item={item} label={'Mở lại ' + item.title} size={size} onOpen={() => onOpen(item)} />)}</View>
    </>}
    {rows.length ? <>
      {!!recent.length && <Text accessibilityRole="header" style={s.sectionTitle}>Tất cả tài liệu</Text>}
      {mobile ? <View style={s.mobileGrid}>{rows.map(item =>
        <MobileListing key={item.id} item={item} saved={data.saved.includes(item.id)} busy={busy}
          outside={item.type !== 'digital' && !!item.owner?.region && item.owner.region !== viewerRegion}
          onOpen={() => onOpen(item)} onSave={() => onSave(item)} />)}
      </View> : <View style={s.cards}>{rows.map(item => <ListingCard mobile={false} key={item.id} item={item} size={size} onOpen={() => onOpen(item)} />)}</View>}
    </> : <View style={s.empty}><Ionicons name="bookmark-outline" size={26} color={palette.muted} />
      <Text style={s.bold}>{query.trim() ? 'Không tìm thấy tài liệu phù hợp' : 'Chưa có tài liệu trong mục này'}</Text>
      {query.trim() ? <WebButton title="Xóa từ khóa" onPress={() => change('')} /> :
        <WebButton title="Khám phá tài liệu" onPress={onBrowse} />}</View>}
  </>;
}

const s = StyleSheet.create({
  mobileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 },
  librarySearch: { minHeight: 37, paddingHorizontal: 12, minWidth: 166, flexGrow: 1, borderRadius: 9, backgroundColor: 'white', borderColor: palette.line, borderWidth: 1, color: palette.ink },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.84 },
  active: { backgroundColor: palette.tab, borderColor: palette.tabBorder },
  bold: { color: palette.ink, fontSize: 13, fontWeight: '800' },
  hint: { color: palette.muted, fontSize: 12, lineHeight: 17 },
  categoryButton: { minHeight: 37, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11,
    backgroundColor: 'white', borderColor: palette.line, borderWidth: 1, borderRadius: 9 },
  sectionTitle: { color: palette.ink, fontSize: 24, fontWeight: '700', letterSpacing: -0.55 },
  catalogHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '1.5%', rowGap: 13 },
  card: { minWidth: 0, borderRadius: 15, overflow: 'hidden', backgroundColor: 'white', borderColor: palette.line, borderWidth: 1 },
  cardHover: { borderColor: '#a9bcd4', shadowColor: palette.navy, shadowOpacity: 0.13, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  cardArt: { height: 135, position: 'relative', justifyContent: 'center', overflow: 'hidden' },
  photo: { height: '100%', width: '100%' },
  artRing: { position: 'absolute', width: 138, height: 138, borderRadius: 69, borderWidth: 1, right: -30, top: -5, opacity: 0.45 },
  artRingSmall: { position: 'absolute', width: 94, height: 94, borderRadius: 47, borderWidth: 1, right: -8, top: 17, opacity: 0.45 },
  artCopy: { width: '72%', paddingLeft: 15, gap: 5 },
  artCategory: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.8 },
  artTitle: { fontSize: 16, lineHeight: 20, fontWeight: '600', color: palette.ink },
  artIcon: { position: 'absolute', right: 14, bottom: 13 },
  cardBody: { padding: 15, gap: 9, flex: 1 },
  cardCategory: { color: palette.muted, fontSize: 11, fontWeight: '700' },
  cardTitle: { color: palette.ink, fontSize: 14, lineHeight: 18, fontWeight: '600', minHeight: 36 },
  owner: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  ownerName: { color: palette.ink, fontSize: 12, fontWeight: '700' },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e5edfa' },
  avatarText: { fontSize: 11, fontWeight: '800', color: palette.navy },
  cardFoot: { marginTop: 'auto', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderColor: palette.line, paddingTop: 8 },
  cost: { color: '#805b08', fontSize: 14, fontWeight: '900' },
  free: { color: palette.primary },
  empty: { gap: 8, padding: 24, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, alignItems: 'center' },
});
