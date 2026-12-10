import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { bookListingCategory, listingCategories, listingLabels, pdfListingCategory, photoListingCategory, type Listing, type PublishedListingType } from '../../../../../../packages/contracts';
import { BookCover, Button } from '../../ui';
import { price } from '../../models';

type CatalogFilter = PublishedListingType | '';
type CategoryFilter = typeof listingCategories[number] | '';
type ModeChip = { id: PublishedListingType; label: string; icon: keyof typeof Ionicons.glyphMap; color: string };
const filters: ModeChip[] = [
  { id: 'digital', label: 'Miễn phí (PDF)', icon: 'document-text', color: '#19758E' },
  { id: 'points', label: 'Đổi điểm', icon: 'layers', color: '#A96C11' },
  { id: 'sale', label: 'Mua giá rẻ (VNĐ)', icon: 'pricetag', color: '#8C571D' },
];
const categories = [
  { id: '', label: 'Tất cả', title: 'Tất cả', surface: '#D5F1EF', edge: '#41978B',
    image: require('../../../../assets/categories/all.png') },
  { id: pdfListingCategory, label: 'Tài liệu PDF', title: 'Tài liệu PDF', surface: '#D7EAFC', edge: '#4584BD',
    image: require('../../../../assets/categories/pdf.png') },
  { id: bookListingCategory, label: bookListingCategory, title: 'Sách &\nGiáo trình', surface: '#FFDEAB', edge: '#B5772F',
    image: require('../../../../assets/categories/books.png') },
  { id: photoListingCategory, label: photoListingCategory, title: 'Tài liệu Photo', surface: '#E6E8E7', edge: '#687B75',
    image: require('../../../../assets/categories/photo.png') },
] as const;
const colors = {
  digital: { ink: '#0D7490', surface: '#E0F2FE' },
  sale: { ink: '#1B7F5A', surface: '#E6F4EE' },
  points: { ink: '#95520E', surface: '#FEF3C7' },
  gift: { ink: '#1B7F5A', surface: '#E6F4EE' },
  barter: { ink: '#5C437E', surface: '#F1E9FC' },
};
type Props = {
  width: number; desktop: boolean; q: string; setQ: (query: string) => void; filter: CatalogFilter; category: CategoryFilter;
  scope: 'national' | 'local'; onScope: (scope: 'national' | 'local') => void; onFilter: (filter: CatalogFilter) => void; onCategory: (category: CategoryFilter) => void; onClear: () => void;
  catalogState: 'loading' | 'ready' | 'error'; matches: Listing[]; region: string; viewerRegion: string; school?: string;
  onNotifications: () => void; onChat: () => void; onRetry: () => void; onOpen: (item: Listing) => void;
  onRegion: () => void; onPrint: () => void;
};

export function DiscoveryHome({ width, desktop, q, setQ, filter, scope, category, onScope, onFilter, onCategory, onClear, catalogState, matches, region, school, viewerRegion,
  onNotifications, onChat, onRetry, onOpen, onRegion, onPrint }: Props) {
  const basis = desktop && width >= 1280 ? '24%' : width >= 680 ? '32%' : '48.5%';
  return <>
    <View style={s.top}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Đổi khu vực · ' + region} style={s.location} onPress={onRegion}>
        <Ionicons name="location-outline" color="#1B7F5A" size={17} />
        <Text numberOfLines={1} style={s.locationText}>{[region, school].filter(Boolean).join(' · ')}</Text>
        <Ionicons name="chevron-down" size={13} color="#5C7267" />
      </Pressable>
      <View style={s.spacer} />
      <Pressable accessibilityRole="button" accessibilityLabel="Hộp thư 1-1" style={s.iconButton} onPress={onChat}>
        <Ionicons name="mail-outline" color="#0F3D2E" size={19} />
      </Pressable>
      {!desktop && <Pressable accessibilityRole="button" accessibilityLabel="Thông báo" style={s.iconButton} onPress={onNotifications}>
        <Ionicons name="notifications-outline" color="#0F3D2E" size={19} />
      </Pressable>}
    </View>
    <View style={s.searchRow}>
      <View style={s.search}>
        <Ionicons name="search-outline" color="#5C7267" size={17} />
        <TextInput accessibilityLabel="Tìm tài liệu" placeholder="Tìm giáo trình, đề thi…" placeholderTextColor="#587167"
          value={q} onChangeText={setQ} returnKeyType="search" style={s.input} />
        {!!q && <Pressable accessibilityRole="button" accessibilityLabel="Xóa từ khóa" onPress={() => setQ('')}>
          <Ionicons name="close-circle-outline" color="#5C7267" size={17} />
        </Pressable>}
      </View>
      <View style={s.scope}>
        {(['national', 'local'] as const).map(item => <Pressable key={item} accessibilityRole="button"
          accessibilityLabel={item === 'national' ? 'Toàn quốc' : 'Nội vùng'} accessibilityState={{ selected: scope === item }} aria-pressed={scope === item}
          onPress={() => onScope(item)} style={[s.scopeButton, scope === item && (item === 'national' ? s.scopeForest : s.selected)]}>
          {item === 'national' && <Ionicons name="globe-outline" size={14} color={scope === item ? '#FBBF24' : '#1B7F5A'} />}
          <Text style={[s.scopeText, scope === item && s.onPrimary]}>{item === 'national' ? '63 tỉnh' : 'Nội vùng'}</Text>
        </Pressable>)}
      </View>
    </View>
    <View style={[s.hero, desktop && s.heroWide]}>
      <View style={s.heroCopy}>
        <Text accessibilityRole="header" style={[s.heroTitle, desktop && s.heroTitleWide]}>AI tóm tắt & Ôn Quiz nhanh</Text>
        <Text style={s.heroDetail}>Tải PDF, đổi điểm và mua tài liệu nội vùng</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Đặt in PDF" style={s.heroAction} onPress={onPrint}>
          <Ionicons name="print-outline" size={15} color="#10241B" />
          <Text style={s.heroActionText}>Đặt in PDF</Text>
        </Pressable>
      </View>
      <View style={s.heroIcon}><Ionicons name="document-text-outline" size={desktop ? 34 : 25} color="#FBBF24" />
        <Text style={s.heroIconText}>PDF AI</Text></View>
    </View>
    <View style={s.discovery}>
      <Text accessibilityRole="header" style={s.sectionTitle}>Khám phá danh mục</Text>
      <View style={s.categoryRow}>
        {categories.map(item => {
          const selected = item.id === category;
          return <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label}
            accessibilityState={{ selected }} aria-pressed={selected} onPress={() => onCategory(item.id)}
            style={({ pressed }) => [s.category, desktop && s.categoryWide, { backgroundColor: item.surface },
              selected && { borderColor: item.edge }, pressed && s.pressed]}>
            <Image accessibilityIgnoresInvertColors accessible={false} source={item.image} resizeMode="contain"
              style={[s.categoryImage, desktop && s.categoryImageWide]} />
            <Text style={s.categoryLabel}>{item.title}</Text>
            {selected && <View style={[s.check, { backgroundColor: item.edge }]} pointerEvents="none">
              <Ionicons name="checkmark" color="#fff" size={11} />
            </View>}
          </Pressable>;
        })}
      </View>
      <View style={s.filters}>
        {filters.map(item => {
          const selected = item.id === filter;
          return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
            accessibilityState={{ selected }} aria-pressed={selected} onPress={() => onFilter(selected ? '' : item.id)}
            style={[s.chip, selected && s.selected]}>
            <Ionicons name={item.icon} size={14} color={selected ? '#fff' : item.color} />
            <Text style={[s.chipText, selected && s.onPrimary]}>{item.label}</Text>
          </Pressable>;
        })}
      </View>
    </View>
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.sectionTitle}>{filter ? listingLabels[filter] + (scope === 'local' ? ' · ' + region : '') :
        scope === 'national' ? 'Học liệu toàn quốc' : 'Nội vùng ' + region}</Text>
      {catalogState === 'ready' && <Text style={s.sectionCount}>{matches.length} tài liệu</Text>}
    </View>
    {catalogState === 'loading' ? <ActivityIndicator accessibilityLabel="Đang tải tài liệu" color="#1B7F5A" /> :
      catalogState === 'error' ? <View style={s.empty}><Text style={s.cardTitle}>Chưa tải được danh mục</Text><Button caption="Thử lại" alt onPress={onRetry} /></View> :
      matches.length ? <View style={s.grid}>{matches.map(item => {
        const appearance = colors[item.type];
        const digital = item.type === 'digital';
        const outside = !digital && !!item.owner?.region && item.owner.region !== viewerRegion;
        const locationColor = outside ? '#95520E' : appearance.ink;
        const location = digital ? 'Toàn quốc' + (item.pdfPageCount ? ' · ' + item.pdfPageCount + ' trang' : '') :
          (outside ? 'Ngoài vùng · ' : '') + (item.owner?.region || region);
        return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => onOpen(item)}
          style={({ pressed }) => [s.card, { flexBasis: basis }, pressed && s.pressed]}>
          <View style={s.art}>
            <BookCover doc={item} />
            <Text style={[s.badge, { color: appearance.ink, backgroundColor: appearance.surface }]}>{listingLabels[item.type]}</Text>
            {(digital ? item.studyAvailable : !!item.cover?.trim() && !item.coverSource && !item.coverIllustration) && <Text style={[s.artNote, digital && s.aiNote]}>
              {digital ? 'Study Copilot' : 'Ảnh bìa thực'}
            </Text>}
          </View>
          <View style={s.cardText}>
            <View style={s.top}><Ionicons name={digital ? 'globe-outline' : outside ? 'lock-closed-outline' : 'location-outline'} size={13} color={locationColor} />
              <Text numberOfLines={1} style={[s.meta, { color: locationColor }]}>{location}</Text></View>
            <Text numberOfLines={2} style={s.cardTitle}>{item.title}</Text>
            <Text numberOfLines={1} style={s.author}>{item.owner?.name || item.subject}</Text>
            <Text style={[s.cost, { color: appearance.ink }]}>{price(item)}</Text>
          </View>
        </Pressable>;
      })}</View> : <View style={s.empty}><Text style={s.cardTitle}>{q || filter || category ? 'Không tìm thấy tài liệu phù hợp' : 'Chưa có tài liệu trong mục này'}</Text>
        {!!(q || filter || category) && <Button caption="Xóa bộ lọc" alt onPress={onClear} />}</View>}
  </>;
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  spacer: { flex: 1 },
  location: { maxWidth: '78%', minWidth: 0, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, minHeight: 40,
    borderRadius: 24, backgroundColor: '#fff', borderColor: '#D4E4DC', borderWidth: 1 },
  locationText: { flexShrink: 1, color: '#0F3D2E', fontSize: 13, fontWeight: '700' },
  iconButton: { width: 42, height: 42, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#D4E4DC' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  search: { flex: 1, minWidth: 0, alignItems: 'center', flexDirection: 'row', gap: 7, paddingHorizontal: 9,
    borderRadius: 12, borderWidth: 1, borderColor: '#DCE8E1', backgroundColor: '#fff' },
  input: { flex: 1, minWidth: 0, minHeight: 43, color: '#10241B', fontSize: 13 },
  scope: { backgroundColor: '#E6EFEA', padding: 3, flexDirection: 'row', gap: 2, borderRadius: 12 },
  scopeButton: { flexDirection: 'row', gap: 3, alignItems: 'center', paddingHorizontal: 7, minHeight: 37, borderRadius: 9 },
  scopeForest: { backgroundColor: '#0F3D2E' },
  scopeText: { color: '#3B5246', fontSize: 11, fontWeight: '800' },
  hero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    backgroundColor: '#0F3D2E', borderRadius: 18, padding: 15 },
  heroWide: { padding: 26, minHeight: 160 },
  heroCopy: { flex: 1, alignItems: 'flex-start', gap: 5 },
  heroTitle: { color: '#fff', fontSize: 19, lineHeight: 24, fontWeight: '900' },
  heroTitleWide: { fontSize: 35, lineHeight: 40 },
  heroDetail: { color: '#D5EBDF', fontSize: 13 },
  heroAction: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5, paddingHorizontal: 10,
    minHeight: 37, borderRadius: 18, backgroundColor: '#E59A24' },
  heroActionText: { color: '#10241B', fontSize: 13, fontWeight: '800' },
  heroIcon: { width: 68, height: 68, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: '#205A43', borderWidth: 1, borderColor: '#4A7C65' },
  heroIconText: { color: '#A7F3D0', fontSize: 10, fontWeight: '800' },
  discovery: { gap: 10 },
  categoryRow: { flexDirection: 'row', alignItems: 'stretch', gap: 7 },
  category: { flex: 1, minWidth: 0, minHeight: 106, paddingHorizontal: 3, paddingVertical: 8, gap: 4,
    alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, borderWidth: 2, borderColor: 'transparent' },
  categoryWide: { minHeight: 144, padding: 14 },
  categoryImage: { width: '100%', maxWidth: 69, height: 61 },
  categoryImageWide: { maxWidth: 96, height: 84 },
  categoryLabel: { flex: 1, textAlign: 'center', textAlignVertical: 'center', color: '#142C23', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  check: { position: 'absolute', top: 4, right: 4, borderRadius: 9, width: 16, height: 16, justifyContent: 'center', alignItems: 'center' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  chip: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, borderRadius: 20, backgroundColor: '#EDF4F0' },
  selected: { backgroundColor: '#1B7F5A' },
  chipText: { color: '#3B5246', fontSize: 12, fontWeight: '700' },
  onPrimary: { color: '#fff' },
  section: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', justifyContent: 'space-between', gap: 5 },
  sectionTitle: { color: '#10241B', fontSize: 18, fontWeight: '900' },
  sectionCount: { color: '#5C7267', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '1.3%', rowGap: 10 },
  card: { minWidth: 0, borderRadius: 16, padding: 8, borderColor: '#E2ECE7', borderWidth: 1, backgroundColor: '#fff' },
  pressed: { opacity: 0.77 },
  art: { borderRadius: 12, backgroundColor: '#EAF3EF', minHeight: 125, paddingVertical: 11, justifyContent: 'center', alignItems: 'center' },
  badge: { position: 'absolute', top: 5, left: 5, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 10, fontSize: 10, fontWeight: '800' },
  artNote: { position: 'absolute', right: 4, bottom: 5, backgroundColor: '#fff', color: '#0F3D2E',
    borderRadius: 5, paddingHorizontal: 5, paddingVertical: 3, fontSize: 9, fontWeight: '800' },
  aiNote: { backgroundColor: '#0D7490', color: '#fff' },
  cardText: { gap: 4, paddingHorizontal: 3, paddingVertical: 6 },
  meta: { flexShrink: 1, fontSize: 11, fontWeight: '800' },
  author: { fontSize: 11, color: '#5C7267' },
  cardTitle: { color: '#10241B', fontSize: 14, lineHeight: 19, fontWeight: '800' },
  cost: { fontSize: 14, fontWeight: '900' },
  empty: { alignItems: 'flex-start', padding: 15, gap: 8, borderRadius: 14, backgroundColor: '#EDF4F0' },
});
