import { PriceBadge, SellerRating, type Collection } from './CollectionRows';
import { MobileListing, MobileShelf, MobileCategories, RecentViews } from './MobileShelf';
import { palette } from '../../palette';
import { useFeature } from '../network/useFeature';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { bookListingCategory, discoverySorts, listingCategories, pdfListingCategory, photoListingCategory,
  type DiscoveryFilters as Filters, type Listing, type PublishedListingType } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { BookCover, Button } from '../../ui';
import { price } from '../../models';
import { DiscoveryFilters, DiscoverySortMenu } from './DiscoveryFilters';

type CatalogFilter = PublishedListingType | '';
type CategoryFilter = typeof listingCategories[number] | '';
type Scope = 'national' | 'local';
const quickFilters = [
  { id: 'points', label: 'Đổi điểm', icon: 'ellipse-outline', ink: '#786019', surface: '#FBF4DC' },
  { id: 'sale', label: 'Mua bán', icon: 'cart-outline', ink: '#584A86', surface: '#F0EBF8' },
  { id: 'digital', label: 'File tài liệu', icon: 'document-text-outline', ink: palette.primaryHover, surface: palette.tint },
] as const;
const categories = [
  { id: '', title: 'Tất cả', surface: palette.tint, image: require('../../../../assets/categories/all.png') },
  { id: pdfListingCategory, title: 'Tài liệu số', surface: '#DBECFB' },
  { id: bookListingCategory, title: 'Sách & giáo trình', surface: '#FBE3B5', image: require('../../../../assets/categories/books.png') },
  { id: photoListingCategory, title: 'Tài liệu Photo', surface: palette.line, image: require('../../../../assets/categories/photo.png') },
] as const;

type Props = {
  onCollection: (list: Collection) => void; viewerName?: string; avatar?: string; onLibrary: () => void;
  viewerId?: string; api: Api; width: number; desktop: boolean; q: string; setQ: (query: string) => void;
  filter: CatalogFilter; category: CategoryFilter; scope: Scope; onScope: (scope: Scope) => void;
  onFilter: (filter: CatalogFilter) => void; onCategory: (category: CategoryFilter) => void; onClear: () => void;
  discovery: Filters; onDiscovery: (value: Filters) => void; onSort: (sort: Filters['sort']) => void; latestOnly: boolean; onLatest: () => void;
  catalogState: 'loading' | 'ready' | 'error'; matches: Listing[]; newest: Listing[];
  region: string; viewerRegion: string; school?: string; saved: string[]; onSave: (item: Listing) => void;
  onInbox: () => void; onNotifications: () => void; onRetry: () => void; onOpen: (item: Listing, batch?: string) => void; onRegion: () => void;
};

export function DiscoveryHome({ onCollection, viewerName, avatar, onLibrary, viewerId, api, width, desktop, q, setQ, filter, scope, category, onScope, onFilter, onCategory, onClear,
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
  const [sortOpen, setSortOpen] = useState(false);
  const count = Number(!!discovery.schoolRegion);
  const filtered = !!(q.trim() || filter || category || count);
  const sortLabel = discoverySorts.find(([id]) => id === discovery.sort)?.[1];
  const openFilters = () => { Keyboard.dismiss(); setFiltersOpen(true); };
  const basis = desktop && width >= 1280 && matches.length !== 3 ? '23.5%' : width >= 680 ? '32%' : '48.9%';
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
      {avatar ? <Image source={{uri: avatar}} style={s.avatar} /> :
        <View style={s.avatar}><Ionicons name="book-outline" color={palette.ink} size={20} /></View>}
      <View style={s.identity}>
        <Text numberOfLines={1} style={s.brand}>{viewerName || 'EduShare'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Đổi khu vực · ' + region} style={s.location} onPress={onRegion}>
          <Ionicons name="location-outline" color={palette.primaryHover} size={14} />
          <Text numberOfLines={1} style={s.locationText}>{school ? school + ' · ' + region : region}</Text>
          <Ionicons name="chevron-down" size={11} color={palette.muted} />
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Thư viện" style={s.bell} onPress={onLibrary}>
        <Ionicons name="book-outline" size={21} color={palette.ink} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Tin nhắn" style={s.bell} onPress={onInbox}>
        <Ionicons name="chatbubble-ellipses-outline" color={palette.ink} size={21} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Thông báo" style={s.bell} onPress={onNotifications}>
        <Ionicons name="notifications-outline" color={palette.ink} size={22} />
      </Pressable>
    </View>}


    <View style={desktop ? s.discoveryHero : undefined}>
      {desktop && <>
        <Image accessible={false} source={require('../../../../assets/library-hero.webp')} resizeMode="cover" style={s.heroArt} />
        <Text style={s.heroTitle}>Bạn muốn học gì hôm nay?</Text>
        <Text style={s.heroCaption}>Tìm giáo trình, đề cương và tài liệu từ cộng đồng sinh viên.</Text>
      </>}
    <View style={[s.search, desktop ? {width: '70%'} : {backgroundColor: palette.search, borderWidth: 0}]}>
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
    {!desktop && <>
      {!filtered && !latestOnly && <MobileShelf key={viewerId} api={api} viewerId={viewerId}
        suggestion={matches.find(item => item.type === 'digital') ?? matches[0]}
        onOpen={onOpen} />}
      <MobileCategories category={category} onCategory={onCategory} />
    </>}
    {desktop && <>
    <View style={s.categoryRow}>
      {categories.map(item => {
        const selected = item.id === category;
        return <Pressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title}
          accessibilityState={{ selected }} aria-pressed={selected} onPress={() => onCategory(item.id)}
          style={({ pressed }) => [s.category, s.categoryWide, { backgroundColor: selected ? palette.primaryHover : item.surface }, pressed && s.pressed]}>
          {'image' in item ? <Image accessible={false} source={item.image} resizeMode="contain" style={[s.categoryImage, desktop && {width: 38, height: 38}]} /> :
            <View><Ionicons name="document-text" size={30} color={selected ? '#D6F2F7' : '#227ABD'} /></View>}
          <Text style={[s.categoryLabel, desktop && {flexShrink: 1}, selected && s.onPrimary]}>{item.title}</Text>
          {selected && <View pointerEvents="none" style={s.check}>
            <Ionicons name="checkmark" color={palette.primaryHover} size={11} />
          </View>}
        </Pressable>;
      })}
    </View>

    <View style={desktop ? s.section : undefined}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.horizontal} contentContainerStyle={s.quickFilters}>
      {quickFilters.map(item => {
        const selected = item.id === filter;
        return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected }} aria-pressed={selected}
          onPress={() => onFilter(selected ? '' : item.id)}
          style={[s.chip, { backgroundColor: selected ? palette.primary : item.surface }]}>
          <Ionicons name={item.icon} size={14} color={selected ? '#fff' : item.ink} />
          <Text style={[s.chipText, { color: selected ? '#fff' : item.ink }]}>{item.label}</Text>
        </Pressable>;
      })}
    </ScrollView>
    {desktop && scopePicker}
    </View></>}

    {!desktop && !filtered && !latestOnly && scope === 'national' && <RecentViews
      key={viewerId} viewerId={viewerId} api={api} onOpen={onOpen} onCollection={onCollection} />}
    {viewerId && catalogState === 'ready' && !filtered && !latestOnly &&
      <ForYou onCollection={desktop ? undefined : onCollection} key={[viewerId, scope, region].join(':')} api={api} region={scope === 'local' ? region : ''}
        width={width} onOpen={onOpen} cardLocation={cardLocation} />}

    {catalogState === 'ready' && showRecentShelf && !filtered && !latestOnly && <View style={s.group}>
      <View style={s.section}>
        <Text accessibilityRole="header" style={s.sectionTitle}>Tài liệu mới</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Xem tất cả tài liệu mới" onPress={desktop ? onLatest : () => onCollection({title: 'Tài liệu mới'})} style={s.allRecent}>
          <Text style={s.allText}>{desktop ? 'Tất cả' : 'Xem tất cả'}</Text><Ionicons name="chevron-forward" color="#fff" size={13} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.recentRow}>
        {newest.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Tài liệu mới: ' + item.title}
          onPress={() => onOpen(item)} style={({ pressed }) => [s.recentCard, desktop ? {width: 292, minHeight: 144} : {width: Math.min(300, width - 56)}, pressed && s.pressed]}>
          <View style={s.recentCover}><BookCover doc={item} /></View>
          <View style={s.recentBody}>
            <Text numberOfLines={2} style={s.cardTitle}>{item.title}</Text>
            {!!item.owner?.name && <Text numberOfLines={1} style={s.author}>{item.owner.name}</Text>}
            <Text numberOfLines={2} style={s.recentMeta}>{cardLocation(item)}</Text>
            <View style={s.cardMeta}>
              {desktop ? <><Text numberOfLines={1} style={s.cost}>{price(item)}</Text><OwnerStars rating={item.ownerRating} /></> :
                <><PriceBadge item={item} /><SellerRating rating={item.ownerRating} /></>}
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
      </Pressable> : <Pressable accessibilityRole="button" accessibilityLabel={'Sắp xếp theo ' + sortLabel}
        style={s.sort} onPress={() => { Keyboard.dismiss(); setSortOpen(true); }}>
        <Text style={s.sortText}>{sortLabel}</Text><Ionicons name="chevron-down" size={12} color={palette.muted} />
      </Pressable>}
    </View>
    {(filtered || scope === 'local') && catalogState === 'ready' && matches.length > 0 && <View style={s.section}>
      <Text style={s.sortText}>{matches.length} tài liệu đã tải{discovery.schoolRegion || scope === 'local' ? ' · ' + (discovery.schoolRegion || region) : ''}</Text>
      <Pressable accessibilityRole="button" onPress={onClear} hitSlop={8}><Text style={s.cost}>Xóa bộ lọc</Text></Pressable>
    </View>}
    {catalogState === 'loading' ? <ActivityIndicator accessibilityLabel="Đang tải tài liệu" color={palette.primaryHover} /> :
      catalogState === 'error' ? <View style={s.empty}><Text style={s.cardTitle}>Chưa tải được danh mục</Text><Button caption="Thử lại" alt onPress={onRetry} /></View> :
      matches.length ? <View style={desktop ? s.grid : s.mobileGrid}>{matches.map(item => {
        const isSaved = saved.includes(item.id);
        const outside = item.type !== 'digital' && !!item.owner?.region && item.owner.region !== viewerRegion;
        if (!desktop) return <MobileListing key={item.id} item={item} saved={isSaved}
          outside={outside} onOpen={() => { remember(); onOpen(item); }} onSave={() => onSave(item)} />;
        return <View key={item.id} style={[s.card, { flexBasis: basis }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={item.title} onPress={() => { remember(); onOpen(item); }}
            style={({ pressed }) => [s.fillCard, pressed && s.pressed]}>
            <View style={[s.art, desktop && {minHeight:146}]}><BookCover doc={item} /></View>
            <View style={[s.cardText, desktop && {padding:7, gap:5}]}>
              <Text numberOfLines={2} style={[s.cardTitle, desktop && {fontSize:15, lineHeight:20}]}>{item.title}</Text>
              <Text numberOfLines={1} style={s.author}>{item.owner?.name || item.subject}</Text>
              <View style={s.cardMeta}>
                <Ionicons name={outside ? 'lock-closed-outline' : 'location-outline'} size={12} color={outside ? '#95520E' : palette.muted} />
                <Text numberOfLines={2} style={s.meta}>{cardLocation(item)}</Text>
                <OwnerStars rating={item.ownerRating} />
              </View>
              <Text style={[s.cost, {marginTop: 'auto'}]}>{price(item)}</Text>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={(isSaved ? 'Bỏ lưu ' : 'Lưu ') + item.title}
            accessibilityState={{ selected: isSaved }} style={s.bookmark} onPress={() => onSave(item)}>
            <Ionicons name={isSaved ? 'bookmark' : 'bookmark-outline'} size={17} color={palette.primary} />
          </Pressable>
        </View>;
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
function ForYou({ api, region, width, onOpen, cardLocation, onCollection }: {
  onCollection?: (list: Collection) => void;
  api: Api; region: string; width: number; onOpen: (item: Listing, batch?: string) => void; cardLocation: (item: Listing) => string;
}) {
  const { data } = useFeature<{ batch: string; items: Suggested[] }>(api,
    '/recommendations' + (region ? '?region=' + encodeURIComponent(region) : ''));
  const [expanded, setExpanded] = useState(false);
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
  const cards = rows.map(item => <View key={item.id} style={[s.suggestion, !expanded && { width: Math.min(315, width - 56) }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={'Gợi ý ' + item.title + '. ' + item.reason}
      onPress={() => onOpen(item, data?.batch)} style={({ pressed }) => [s.suggestBody, pressed && s.pressed]}>
      <View style={s.recentCover}><BookCover doc={item} /></View>
      <View style={s.recentBody}>
        <Text numberOfLines={2} style={[s.cardTitle, { paddingRight: 24 }]}>{item.title}</Text>
        <Text numberOfLines={1} style={s.author}>{item.owner?.name}</Text>
        <Text numberOfLines={onCollection ? 2 : 1} style={s.recentMeta}>{cardLocation(item)}</Text>
        <View style={s.cardMeta}>{onCollection ? <><PriceBadge item={item} /><SellerRating rating={item.ownerRating} /></> :
          <><Text style={s.cost}>{price(item)}</Text><OwnerStars rating={item.ownerRating} /></>}</View>
      </View>
    </Pressable>
    <Text numberOfLines={2} style={s.reason}><Ionicons name="book-outline" size={13} />  {item.reason}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={'Không quan tâm ' + item.title}
      onPress={() => hide(item.id)} style={s.dismiss}><Ionicons name="close" color={palette.muted} size={17} /></Pressable>
  </View>);
  return <View style={s.group}>
    <View style={s.section}>
      <Text accessibilityRole="header" style={s.sectionTitle}><Ionicons name="sparkles-outline" size={18} color={palette.primaryHover} /> Dành cho bạn</Text>
      {(onCollection || rows.length > 1) && <Pressable accessibilityRole="button" accessibilityLabel={onCollection ? 'Xem tất cả dành cho bạn' : undefined}
        accessibilityState={onCollection ? undefined : { expanded }} onPress={() => onCollection
          ? onCollection({title: 'Dành cho bạn', items: rows, batch: data?.batch}) : setExpanded(!expanded)} hitSlop={8}>
        <Text style={s.cost}>{expanded ? 'Thu gọn' : 'Xem tất cả ›'}</Text>
      </Pressable>}
    </View>
    {!!error && <Text accessibilityRole="alert">{error}</Text>}
    {expanded ? <View style={s.group}>{cards}</View> :
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.recentRow}>{cards}</ScrollView>}
  </View>;
}

function OwnerStars({ rating }: { rating?: number }) {
  if (typeof rating !== 'number' || !Number.isFinite(rating)) return null;
  const score = rating.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return <View style={s.stars} accessible accessibilityLabel={'Uy tín người đăng ' + score + ' trên 5'}>
    <Ionicons name="star" size={12} color="#A96516" />
    <Text style={s.score}>{score}</Text>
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
  scope: { backgroundColor: palette.line, padding: 3, flexDirection: 'row', gap: 1, borderRadius: 11 },
  scopeButton: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, minHeight: 38, borderRadius: 8 },
  scopeActive: { backgroundColor: '#fff' },
  scopeText: { color: palette.primary, fontSize: 12, fontWeight: '600' },
  scopeTextActive: { color: palette.ink, fontWeight: '800' },
  search: { minHeight: 45, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 11, paddingRight: 4,
    borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  input: { flex: 1, minWidth: 0, minHeight: 42, color: palette.ink, fontSize: 14 },
  clearSearch: { padding: 5 },
  filterButton: { minWidth: 42, height: 39, paddingHorizontal: 6, borderRadius: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  filterSelected: { backgroundColor: palette.line },
  counter: { color: palette.primaryHover, fontSize: 11, fontWeight: '800' },
  categoryRow: { flexDirection: 'row', alignItems: 'stretch', gap: 7 },
  category: { flex: 1, minWidth: 0, minHeight: 94, paddingHorizontal: 4, paddingVertical: 7,
    alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 15 },
  categoryWide: { flexDirection: 'row', minHeight: 70, paddingHorizontal: 14, gap: 8 },
  discoveryHero: { backgroundColor: palette.navy, padding: 24, borderRadius: 18, overflow: 'hidden', gap: 10 },
  heroArt: {position: 'absolute', right: 0, top: 0, width: '29%', height: '100%' },
  heroTitle: {color: '#fff', fontSize: 27, lineHeight: 35, fontWeight: '700', width: '70%' },
  heroCaption: {color: palette.selected, width: '70%', fontSize: 14, marginBottom: 5 },
  categoryImage: { width: '94%', maxWidth: 62, height: 46 },
  categoryLabel: { textAlign: 'center', color: palette.ink, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  check: { position: 'absolute', top: 5, right: 5, borderRadius: 9, width: 16, height: 16, justifyContent: 'center', alignItems: 'center', backgroundColor: palette.search },
  horizontal: { flexGrow: 0 },
  quickFilters: { flexDirection: 'row', gap: 5 },
  chip: { minHeight: 35, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, borderRadius: 18 },
  chipText: { fontSize: 12, fontWeight: '700' },
  onPrimary: { color: '#fff' },
  suggestion: { padding: 10, gap: 8, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff', borderRadius: 15 },
  suggestBody: { flexDirection: 'row', gap: 11, alignItems: 'center', flexGrow: 1 },
  dismiss: { position: 'absolute', top: 0, right: 0, height: 38, width: 38, alignItems: 'center', justifyContent: 'center' },
  reason: { backgroundColor: palette.tint, color: palette.primaryHover, borderRadius: 8, fontSize: 12, padding: 7, overflow: 'hidden' },
  group: { gap: 9 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: palette.ink, fontSize: 18, fontWeight: '700', flexShrink: 1 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, flexShrink: 1 },
  sortText: { color: palette.muted, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  allRecent: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: palette.primary, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 9 },
  allText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  recentRow: { flexDirection: 'row', gap: 9 },
  recentCard: { flexDirection: 'row', gap: 9, alignItems: 'center', width: 225, padding: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, borderRadius: 13 },
  recentCover: { backgroundColor: palette.tint, borderRadius: 8, overflow: 'hidden' },
  recentBody: { flex: 1, minWidth: 0, gap: 4 },
  recentMeta: { fontSize: 11, color: palette.muted, flexShrink: 1 },
  mobileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '2%', rowGap: 9 },
  card: { minWidth: 0, borderRadius: 14, padding: 7, borderColor: palette.line, borderWidth: 1, backgroundColor: '#fff' },
  pressed: { opacity: 0.76 },
  art: { borderRadius: 10, backgroundColor: palette.tint, minHeight: 107, paddingVertical: 5, justifyContent: 'center', alignItems: 'center' },
  bookmark: { position: 'absolute', right: 8, top: 8, width: 38, height: 38, backgroundColor:'#FFFFFFEC', borderRadius:19, alignItems: 'center', justifyContent: 'center' },
  fillCard: { flexGrow: 1 },
  cardText: { flexGrow: 1, gap: 2, paddingHorizontal: 2, paddingTop: 6, paddingBottom: 2 },
  cardMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 3, marginTop: 1 },
  meta: { flex: 1, color: palette.muted, fontSize: 11, lineHeight: 15 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 3 },
  score: { color: '#89531B', fontSize: 11, fontWeight: '700' },
  author: { fontSize: 11, color: palette.muted },
  cardTitle: { color: palette.ink, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  cost: { color: palette.primaryHover, fontSize: 13, fontWeight: '800' },
  empty: { alignItems: 'flex-start', padding: 15, gap: 8, borderRadius: 14, backgroundColor: palette.tint },
});
