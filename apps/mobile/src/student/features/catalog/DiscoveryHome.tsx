// Hiển thị trang chủ, mục Dành cho bạn và các danh sách tài liệu.
import { UnreadBadge, type Counts } from '../account/Unread';
import { SeeAll, PriceBadge, SellerRating, type Collection } from './CollectionRows';
import { ListingTile, MobileShelf, CatalogCategories, RecentViews } from './MobileShelf';
import { palette } from '../../palette';
import { useFeature } from '../network/useFeature';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Keyboard, Modal, useWindowDimensions, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { discoverySorts, listingCategories,
  type DiscoveryFilters as Filters, type Listing, type PublishedListingType } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { BookCover, Button } from '../../ui';
import { DiscoveryFilters, DiscoverySortMenu } from './DiscoveryFilters';

type CatalogFilter = PublishedListingType | '';
type CategoryFilter = typeof listingCategories[number] | '';
type Scope = 'national' | 'local';
const quickFilters = [
  { id: 'points', label: 'Đổi điểm', icon: 'ellipse-outline' },
  { id: 'sale', label: 'Mua bán', icon: 'cart-outline' },
  { id: 'digital', label: 'File tài liệu', icon: 'document-text-outline' },
] as const;
const featuredOptions = [
  ['', 'Tất cả'], ['points', 'Đổi điểm'], ['digital', 'Miễn phí'], ['sale', 'Giá bán'],
] as const;
type Props = {
  counts: Counts;
  featuredType: CatalogFilter; onFeatured: (type: CatalogFilter) => void;
  onCollection: (list: Collection) => void; viewerName?: string; avatar?: string;
  viewerId?: string; api: Api; width: number; desktop: boolean; q: string; setQ: (query: string) => void;
  filter: CatalogFilter; category: CategoryFilter; scope: Scope; onScope: (scope: Scope) => void;
  onFilter: (filter: CatalogFilter) => void; onCategory: (category: CategoryFilter) => void; onClear: () => void;
  discovery: Filters; onDiscovery: (value: Filters) => void; onSort: (sort: Filters['sort']) => void; latestOnly: boolean; onLatest: () => void;
  catalogState: 'loading' | 'ready' | 'error'; matches: Listing[]; newest: Listing[];
  region: string; viewerRegion: string; school?: string; saved: string[]; onSave: (item: Listing) => void;
  onInbox: () => void; onNotifications: () => void; onRetry: () => void; onOpen: (item: Listing, batch?: string) => void; onRegion: () => void;
};

export function DiscoveryHome({ counts, featuredType, onFeatured, onCollection, viewerName, avatar, viewerId, api, width, desktop, q, setQ, filter, scope, category, onScope, onFilter, onCategory, onClear,
  discovery, onDiscovery, onSort, latestOnly, onLatest, catalogState, matches, newest, region, school, viewerRegion,
  saved, onSave, onInbox, onNotifications, onRetry, onOpen, onRegion }: Props) {
  const [recent, setRecent] = useState<string[]>([]);
  const [showRecent, setShowRecent] = useState(false);
  const key = 'edushare:search:' + viewerId;
  useEffect(() => {
    setRecent([]);
    if (!viewerId) return;
    let active = true;
    void AsyncStorage.getItem(key).then(raw => {
      const values = JSON.parse(raw || '[]');
      if (active && Array.isArray(values)) setRecent(values.filter(v => typeof v === 'string').slice(0,5));
    }).catch(() => {});
    return () => { active = false; };
  }, [key, viewerId]);
  function saveRecent(values: string[]) {
    setRecent(values);
    if (viewerId) void AsyncStorage.setItem(key, JSON.stringify(values)).catch(() => {});
  }
  function remember() {
    const term = q.trim();
    if (viewerId && term) saveRecent([term, ...recent.filter(value => value !== term)].slice(0,5));
    setShowRecent(false);
  }
  const [filtersOpen, setFiltersOpen] = useState(false);
  const sortButton = useRef<ComponentRef<typeof Pressable>>(null);
  const { height } = useWindowDimensions();
  const [anchor, setAnchor] = useState<{ left: number; top: number }>();
  useEffect(() => setAnchor(undefined), [height, width]);
  function showFeatured() {
    Keyboard.dismiss();
    sortButton.current?.measureInWindow((x, y, w, h) => {
      const below = y + h + 4;
      const menuHeight = featuredOptions.length * 42 + 10;
      setAnchor({ left: Math.max(8, x + w - 170),
        top: below + menuHeight + 8 <= height ? below : Math.max(8, y - menuHeight - 4) });
    });
  }
  const featuredLabel = featuredOptions.find(([key]) => key === featuredType)?.[1] || 'Sắp xếp';
  const [sortOpen, setSortOpen] = useState(false);
  const count = Number(!!discovery.schoolRegion);
  const filtered = !!(q.trim() || filter || category || count);
  const sortLabel = discoverySorts.find(([id]) => id === discovery.sort)?.[1];
  const openFilters = () => { Keyboard.dismiss(); setFiltersOpen(true); };
  const [gridWidth, setGridWidth] = useState(0);
  const columns = Math.max(2, Math.floor((gridWidth + 9) / 274));
  const desktopCardWidth = gridWidth ? Math.floor((gridWidth + 9) / columns) - 9 : 292;
  const showRecentShelf = newest.length > 0 && (!desktop || matches.length > newest.length ||
    newest.some(item => !matches.some(row => row.id === item.id)));
  const cardLocation = (item: Listing) => {
    const fullSchool = item.owner?.school;
    if (!desktop) return [item.owner?.region || 'Chưa cập nhật khu vực', fullSchool || 'Chưa cập nhật trường'].join(' · ');
    const schoolLabel = fullSchool?.includes('Việt – Hàn') ? 'ĐH VKU' : fullSchool?.includes('Đại học Bách khoa') ? 'ĐH Bách khoa' : fullSchool;
    if (item.type !== 'digital' && item.owner?.region) return [item.owner.region, schoolLabel].filter(Boolean).join(' · ');
    const location = schoolLabel || item.owner?.region || (item.type === 'digital' ? 'Toàn quốc' : region);
    return [location, item.pdfPageCount ? item.pdfPageCount + ' trang' : ''].filter(Boolean).join(' · ');
  };

  const [extraFilters, setExtraFilters] = useState(false);
  const scopePicker = (
      <View style={s.scope}>
        {(['national', 'local'] as const).map(item => <Pressable key={item} accessibilityRole="button"
          accessibilityLabel={item === 'national' ? 'Toàn quốc' : 'Nội vùng'} accessibilityState={{ selected: scope === item }}
          aria-pressed={scope === item} onPress={() => { if (scope !== item) onScope(item); }} style={[s.scopeButton, scope === item && s.scopeActive]}>
          <Text style={[s.scopeText, scope === item && s.scopeTextActive]}>{item === 'national' ? 'Toàn quốc' : 'Nội vùng'}</Text>
        </Pressable>)}
      </View>
  );
  return <>
    {!desktop && <View style={s.top}>
      {!!avatar && <Image source={{uri: avatar}} style={s.avatar} />}
      <View style={s.identity}>
        <Text numberOfLines={1} style={s.brand}>{viewerName || 'EduShare'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Đổi khu vực · ' + region} style={s.location} onPress={onRegion}>
          <Ionicons name="location-outline" color={palette.primaryHover} size={14} />
          <Text numberOfLines={1} style={s.locationText}>{school ? school + ' · ' + region : region}</Text>
          <Ionicons name="chevron-down" size={11} color={palette.muted} />
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Tin nhắn" accessibilityValue={{ text: counts.messages + ' chưa đọc' }} style={s.bell} onPress={onInbox}>
        <Ionicons name="chatbubble-ellipses-outline" color={palette.ink} size={21} />
        <UnreadBadge count={counts.messages} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Thông báo" accessibilityValue={{ text: counts.notifications + ' chưa đọc' }} style={s.bell} onPress={onNotifications}>
        <Ionicons name="notifications-outline" color={palette.ink} size={22} />
        <UnreadBadge count={counts.notifications} />
      </Pressable>
    </View>}


    <View onLayout={desktop ? event => setGridWidth(event.nativeEvent.layout.width) : undefined} style={desktop ? s.discoveryHero : undefined}>
      {desktop && <>
        <Image accessible={false} source={require('../../../../assets/reading-stack.png')} resizeMode="contain" style={s.heroArt} />
        <Text style={s.heroTitle}>Bạn muốn học gì hôm nay?</Text>
        <Text style={s.heroCaption}>Tìm giáo trình, đề cương và tài liệu từ cộng đồng sinh viên.</Text>
      </>}
    <View style={[s.search, desktop ? {width: '70%'} : {backgroundColor: palette.surface, borderWidth: 0}]}>
      <Ionicons name="search-outline" color={palette.muted} size={19} />
      <TextInput accessibilityLabel="Tìm tài liệu" placeholder="Tìm tài liệu, giáo trình..." placeholderTextColor={palette.muted}
        value={q} onFocus={() => setShowRecent(true)} onSubmitEditing={remember} onChangeText={setQ} returnKeyType="search" maxLength={100} style={s.input} />
      {!!q && <Pressable accessibilityRole="button" accessibilityLabel="Xóa từ khóa" onPress={() => setQ('')} style={s.clearSearch}>
        <Ionicons name="close-circle-outline" color={palette.muted} size={17} />
      </Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel="Mở bộ lọc tìm kiếm" onPress={openFilters} style={[s.filterButton, count > 0 && s.filterSelected]}>
        <Ionicons name="options-outline" color={palette.primaryHover} size={22} />
        {count > 0 && <Text style={s.counter}>{count}</Text>}
      </Pressable>
    </View>

    </View>

    {viewerId && showRecent && !q && recent.length > 0 && <ScrollView horizontal keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false} contentContainerStyle={s.quickFilters}>
      {recent.map(term => <Pressable key={term} accessibilityRole="button" style={[s.chip,{backgroundColor:palette.line}]}
        onPress={() => { setQ(term); setShowRecent(false); }}>
        <Ionicons name="time-outline" size={14} color={palette.primaryHover} />
        <Text numberOfLines={1} style={[s.chipText,{maxWidth:165}]}>{term}</Text>
      </Pressable>)}
      <Pressable accessibilityRole="button" style={s.chip} onPress={() => saveRecent([])}><Text style={s.cost}>Xóa lịch sử</Text></Pressable>
    </ScrollView>}
    {!desktop && !filtered && !latestOnly && <MobileShelf key={`shelf:${viewerId}`} api={api} viewerId={viewerId}
      suggestion={matches.find(item => item.type === 'digital') ?? matches[0]} onOpen={onOpen} />}
    <CatalogCategories desktop={desktop} category={category} onCategory={onCategory}>
      {desktop && <Pressable accessibilityRole="button" accessibilityLabel="Hình thức chia sẻ và khu vực"
        accessibilityState={{expanded:extraFilters}} style={[s.moreFilters,(extraFilters || !!filter || scope === 'local') && {backgroundColor:palette.selected}]}
        onPress={() => setExtraFilters(value => !value)}>
        <Ionicons name="filter-outline" size={17} />
        <Text style={s.chipText}>Lọc thêm{filter || scope === 'local' ? ' (' + (Number(!!filter) + Number(scope === 'local')) + ')' : ''}</Text>
        <Ionicons name={extraFilters ? 'chevron-up' : 'chevron-down'} size={14} />
      </Pressable>}
    </CatalogCategories>
    {desktop && extraFilters && <View style={[s.section,s.filterPanel]}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.horizontal} contentContainerStyle={s.quickFilters}>
      {quickFilters.map(item => {
        const selected = item.id === filter;
        return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected }} aria-pressed={selected}
          onPress={() => onFilter(selected ? '' : item.id)}
          style={[s.chip, { backgroundColor: selected ? palette.primary : palette.tint }]}>
          <Ionicons name={item.icon} size={14} color={selected ? '#fff' : palette.ink} />
          <Text style={[s.chipText, { color: selected ? '#fff' : palette.ink }]}>{item.label}</Text>
        </Pressable>;
      })}
    </ScrollView>
    {scopePicker}
    </View>}

    {!desktop && !filtered && !latestOnly && scope === 'national' && <RecentViews
      key={`recent:${viewerId}`} viewerId={viewerId} api={api} onOpen={onOpen} onCollection={onCollection} />}
    {viewerId && catalogState === 'ready' && !filtered && !latestOnly &&
      <ForYou onCollection={onCollection} key={['for-you', viewerId, scope, region].join(':')} api={api} region={scope === 'local' ? region : ''}
        cardWidth={desktop ? desktopCardWidth : Math.min(315, width - 56)} onOpen={onOpen} cardLocation={cardLocation} />}

    {catalogState === 'ready' && showRecentShelf && !filtered && !latestOnly && <View style={s.group}>
      <View style={s.section}>
        <Text accessibilityRole="header" style={s.sectionTitle}>Tài liệu mới</Text>
        <SeeAll label="tài liệu mới" onPress={desktop ? onLatest : () => onCollection({title: 'Tài liệu mới'})} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.recentRow}>
        {newest.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Tài liệu mới: ' + item.title}
          onPress={() => onOpen(item)} style={({ pressed }) => [s.recentCard, desktop ? {width: desktopCardWidth, minHeight: 144} : {width: Math.min(300, width - 56)}, pressed && s.pressed]}>
          <View style={s.recentCover}><BookCover doc={item} /></View>
          <View style={s.recentBody}>
            <Text numberOfLines={2} style={s.cardTitle}>{item.title}</Text>
            {!!item.owner?.name && <Text numberOfLines={1} style={s.author}>{item.owner.name}</Text>}
            <Text numberOfLines={2} style={s.recentMeta}>{cardLocation(item)}</Text>
            <View style={s.cardMeta}>
              <PriceBadge item={item} /><SellerRating rating={item.ownerRating} />
            </View>
          </View>
        </Pressable>)}
      </ScrollView>
    </View>}

    <View style={s.section}>
      <Text accessibilityRole="header" style={s.sectionTitle}>{latestOnly ? 'Tài liệu mới' : filtered ? 'Kết quả tìm kiếm' : 'Tài liệu nổi bật'}</Text>
      {latestOnly ? <Pressable accessibilityRole="button" accessibilityLabel="Quay về tài liệu nổi bật"
        style={s.sort} onPress={onLatest}>
        <Ionicons name="arrow-back-outline" size={13} color={palette.muted} /><Text style={s.sortText}>Nổi bật</Text>
      </Pressable> : !filtered ? <Pressable accessibilityRole="button" accessibilityLabel="Sắp xếp tài liệu nổi bật"
        accessibilityState={{ expanded: !!anchor }} style={s.sort} hitSlop={8}
        ref={sortButton} onPress={showFeatured}>
        <Text style={s.sortLink}>{featuredLabel}</Text>
        <Ionicons name={anchor ? 'chevron-up' : 'chevron-down'} size={14} color={palette.goldInk} />
      </Pressable> : <Pressable accessibilityRole="button" accessibilityLabel={'Sắp xếp theo ' + sortLabel}
        style={s.sort} onPress={() => { Keyboard.dismiss(); setSortOpen(true); }}>
        <Text style={s.sortLink}>{sortLabel}</Text><Ionicons name="chevron-down" size={12} color={palette.goldInk} />
      </Pressable>}
    </View>
    {anchor && !filtered && !latestOnly && <Modal transparent visible onRequestClose={() => setAnchor(undefined)}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Đóng sắp xếp" onPress={() => setAnchor(undefined)} />
      <View style={[s.featuredMenu, anchor]}>
        {featuredOptions.map(([type,label]) => <Pressable key={type} accessibilityRole="button"
          accessibilityLabel={label} accessibilityState={{ selected: featuredType === type }}
          style={[s.featuredRow, featuredType === type && { backgroundColor: palette.selected }]}
          onPress={() => { onFeatured(type); setAnchor(undefined); }}>
          <Text style={[s.sortLink, { fontSize: 14 }]}>{label}</Text>
          {featuredType === type && <Ionicons name="checkmark" color={palette.goldInk} size={16} />}
        </Pressable>)}
      </View>
    </Modal>}
    {(filtered || scope === 'local') && catalogState === 'ready' && matches.length > 0 && <View style={s.section}>
      <Text style={s.sortText}>{matches.length} tài liệu đã tải{discovery.schoolRegion || scope === 'local' ? ' · ' + (discovery.schoolRegion || region) : ''}</Text>
      <Pressable accessibilityRole="button" onPress={onClear} hitSlop={8}><Text style={s.cost}>Xóa bộ lọc</Text></Pressable>
    </View>}
    {catalogState === 'loading' ? <ActivityIndicator accessibilityLabel="Đang tải tài liệu" color={palette.primaryHover} /> :
      catalogState === 'error' ? <View style={s.empty}><Text style={s.cardTitle}>Chưa tải được danh mục</Text><Button caption="Thử lại" alt onPress={onRetry} /></View> :
      matches.length ? <View style={desktop ? s.grid : s.mobileGrid}>{matches.map(item => {
        const isSaved = saved.includes(item.id);
        const outside = item.type !== 'digital' && !!item.owner?.region && item.owner.region !== viewerRegion;
        return <ListingTile key={item.id} item={item} saved={isSaved} desktopWidth={desktop ? width : undefined}
          outside={outside} onOpen={() => { remember(); onOpen(item); }} onSave={() => onSave(item)} />;
      })}</View> : <View style={s.empty}>
        <Text style={s.cardTitle}>{filtered ? 'Không tìm thấy tài liệu phù hợp' : 'Chưa có tài liệu trong mục này'}</Text>
        {(filtered || scope === 'local') && <Button caption={filtered || !desktop ? 'Xóa bộ lọc' : 'Xem toàn quốc'} alt onPress={onClear} />}
      </View>}
    {filtersOpen && <DiscoveryFilters api={api} region={region} value={discovery}
      onClose={() => setFiltersOpen(false)} onApply={value => { setFiltersOpen(false); onDiscovery(value); }} />}
    {sortOpen && <DiscoverySortMenu value={discovery.sort} onClose={() => setSortOpen(false)}
      onSelect={value => { setSortOpen(false); onSort(value); }} />}
  </>;
}

type Suggested = Listing & { reason: string };
function ForYou({ api, region, cardWidth, onOpen, cardLocation, onCollection }: {
  onCollection: (list: Collection) => void;
  api: Api; region: string; cardWidth: number; onOpen: (item: Listing, batch?: string) => void; cardLocation: (item: Listing) => string;
}) {
  const { data } = useFeature<{ batch: string; items: Suggested[] }>(api,
    '/recommendations?preview=1' + (region ? '&region=' + encodeURIComponent(region) : ''));

  const [hidden, setHidden] = useState<string[]>([]);
  const [error, setError] = useState('');
  const rows = data?.items.filter(item => !hidden.includes(item.id));
  if (!rows?.length) return null;
  function hide(doc: string) {
    setError('');
    setHidden(current => [...current, doc]);
    void api('/recommendations/events', 'POST', { doc, kind: 'hide' }).catch(() => {
      setHidden(current => current.filter(id => id !== doc));
      setError('Chưa ẩn được tài liệu. Vui lòng thử lại.');
    });
  }
  const cards = rows.map(item => <View key={item.id} style={[s.suggestion, { width: cardWidth }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Gợi ý ' + item.title + '. ' + item.reason}
      onPress={() => onOpen(item, data?.batch)} style={({ pressed }) => [s.suggestBody, pressed && s.pressed]}>
      <View style={s.recentCover}><BookCover doc={item} /></View>
      <View style={s.recentBody}>
        <Text numberOfLines={2} style={[s.cardTitle, { paddingRight: 24 }]}>{item.title}</Text>
        <Text numberOfLines={1} style={s.author}>{item.owner?.name}</Text>
        <Text numberOfLines={2} style={s.recentMeta}>{cardLocation(item)}</Text>
        <View style={s.cardMeta}><PriceBadge item={item} /><SellerRating rating={item.ownerRating} /></View>
      </View>
    </Pressable>
    <Text numberOfLines={2} style={s.reason}><Ionicons name="book-outline" size={13} />  {item.reason}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={'Không quan tâm ' + item.title}
      onPress={() => hide(item.id)} style={s.dismiss}><Ionicons name="close" color={palette.muted} size={17} /></Pressable>
  </View>);
  return <View style={s.group}>
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.sectionTitle}>Dành cho bạn</Text>
      <SeeAll label="dành cho bạn" onPress={() => onCollection({title: 'Dành cho bạn', items: rows, batch: data?.batch})} />
    </View>
    {!!error && <Text accessibilityRole="alert">{error}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.recentRow}>{cards}</ScrollView>
  </View>;
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  identity: { flex: 1, minWidth: 0, gap: 4 },
  brand: { color: palette.ink, fontSize: 15, fontWeight: '600' },
  avatar: { width: 37, height: 37, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24 },
  locationText: { flexShrink: 1, color: palette.muted, fontSize: 12 },
  bell: { width: 35, height: 44, alignItems: 'center', justifyContent: 'center' },
  scope: { backgroundColor: palette.tint, padding: 3, flexDirection: 'row', gap: 1, borderRadius: 11 },
  scopeButton: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, minHeight: 38, borderRadius: 8 },
  scopeActive: { backgroundColor: palette.accent },
  scopeText: { color: palette.primary, fontSize: 12, fontWeight: '600' },
  scopeTextActive: { color: palette.ink, fontWeight: '600' },
  search: { minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 11, paddingRight: 4,
    borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  input: { flex: 1, minWidth: 0, minHeight: 42, color: palette.ink, fontSize: 14 },
  clearSearch: { padding: 5 },
  filterButton: { minWidth: 42, height: 39, paddingHorizontal: 6, borderRadius: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  filterSelected: { backgroundColor: palette.line },
  counter: { color: palette.primaryHover, fontSize: 11, fontWeight: '600' },
  discoveryHero: { backgroundColor: palette.accent, padding: 24, borderRadius: 18, overflow: 'hidden', gap: 10 },
  heroArt: {position: 'absolute', right: '2%', bottom: 0, width: '26%', height: '94%' },
  heroTitle: {color: palette.ink, fontSize: 27, lineHeight: 35, fontWeight: '700', width: '70%' },
  heroCaption: {color: palette.ink, width: '70%', fontSize: 14, marginBottom: 5 },
  horizontal: { flexGrow: 0 },
  moreFilters: {backgroundColor:palette.surface,flexDirection:'row',gap:6,alignItems:'center',paddingHorizontal:14,borderWidth:1,borderColor:palette.line,borderRadius:12},
  filterPanel: {backgroundColor:palette.surface,padding:10,borderWidth:1,borderColor:palette.line,borderRadius:12},
  quickFilters: { flexDirection: 'row', gap: 5 },
  chip: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 18 },
  chipText: { fontSize: 12, fontWeight: '700' },
  suggestion: { padding: 10, gap: 8, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff', borderRadius: 15 },
  suggestBody: { flexDirection: 'row', gap: 11, alignItems: 'center', flexGrow: 1 },
  dismiss: { position: 'absolute', top: 0, right: 0, height: 38, width: 38, alignItems: 'center', justifyContent: 'center' },
  reason: { backgroundColor: palette.cream, color: palette.primaryHover, borderRadius: 8, fontSize: 12, padding: 7, overflow: 'hidden' },
  group: { gap: 9 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: palette.ink, fontSize: 18, fontWeight: '700', flexShrink: 1 },
  sortLink: { color: palette.goldInk, fontSize: 12, fontWeight: '500', flexShrink: 1 },
  featuredMenu: { position: 'absolute', elevation: 6, shadowColor: '#000', shadowOffset: {width: 0, height: 4}, shadowOpacity: 0.12, shadowRadius: 10, width: 170, borderRadius: 14, padding: 4, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  featuredRow: { minHeight: 42, paddingHorizontal: 12, borderRadius: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, flexShrink: 1 },
  sortText: { color: palette.muted, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  recentRow: { flexDirection: 'row', gap: 9 },
  recentCard: { flexDirection: 'row', gap: 9, alignItems: 'center', width: 225, padding: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, borderRadius: 13 },
  recentCover: { backgroundColor: palette.tint, borderRadius: 8, overflow: 'hidden' },
  recentBody: { flex: 1, minWidth: 0, gap: 4 },
  recentMeta: { fontSize: 11, color: palette.muted, flexShrink: 1 },
  mobileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '1.3%', rowGap: 14 },
  pressed: { opacity: 0.76 },
  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 3, marginTop: 1 },
  meta: { flex: 1, color: palette.muted, fontSize: 11, lineHeight: 15 },
  author: { fontSize: 11, color: palette.muted },
  cardTitle: { color: palette.ink, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  cost: { color: palette.primaryHover, fontSize: 13, fontWeight: '600' },
  empty: { alignItems: 'flex-start', padding: 15, gap: 8, borderRadius: 14, backgroundColor: palette.tint },
});
