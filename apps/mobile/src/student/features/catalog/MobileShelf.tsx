// Hiển thị kệ tài liệu trên màn hình điện thoại.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { viewedIds } from './viewHistory';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { bookListingCategory, pdfListingCategory, photoListingCategory, type Listing } from '../../../../../../packages/contracts';
import { Text } from '../../../components/Typography';
import type { Api } from '../../../services/api';
import { SeeAll, PriceBadge, type Collection } from './CollectionRows';
import { palette } from '../../palette';
import { BookCover, type BookmarkProps } from '../../ui';
import { useFeature } from '../network/useFeature';

type Actions = {
  onOpen: (item: Listing) => void;
};

export function MobileShelf({ viewerId, api, suggestion, onOpen }: Actions & {
  viewerId?: string; api: Api; suggestion?: Listing;
}) {
  const [last, setLast] = useState<{id: string; page: string}>();
  useEffect(() => {
    if (!viewerId) return;
    let active = true;
    void (async () => {
      const id = await AsyncStorage.getItem('edushare:last-reader:' + viewerId);
      if (!id) return;
      const page = await AsyncStorage.getItem('edushare:reader:' + viewerId + ':' + id);
      if (active) setLast({id, page: page || '1'});
    })().catch(() => {});
    return () => { active = false; };
  }, [viewerId]);
  const { data } = useFeature<Listing>(api, last ? '/documents/' + encodeURIComponent(last.id) : '');
  const resume = data?.status === 'approved' && data.type === 'digital' && data.studyAvailable;
  const item = resume ? data : suggestion;
  return <>
    {item && <Pressable accessibilityRole="button" accessibilityLabel={(resume ? "Đọc tiếp " : "Xem tài liệu ") + item.title} onPress={() => onOpen(item)} style={s.banner}>
      <Image accessible={false} source={require('../../../../assets/reading-stack.png')} resizeMode="contain" style={s.stack} />
      <Text style={s.tag}>{resume ? 'Đang đọc' : 'Gợi ý hôm nay'}</Text>
      <Text numberOfLines={2} documentTitle style={s.title}>{item.title}</Text>
      <View style={s.cta}>
        <Text style={s.link}>{resume ? 'Đọc tiếp' : 'Xem tài liệu'}</Text>
        <Feather name="arrow-right" size={16} color={palette.ink} />
      </View>
      {resume && <Text style={s.tag}>Trang {last?.page}{item.pdfPageCount ? ' / ' + item.pdfPageCount : ''}</Text>}
    </Pressable>}
  </>;
}

const categories = [
  ['', 'Tất cả', 'grid'], [pdfListingCategory, 'Tài liệu số', 'file-text'],
  [bookListingCategory, 'Giáo trình', 'book-open'], [photoListingCategory, 'Tài liệu photo', 'copy'],
] as const;
type Category = typeof categories[number][0];

export function CatalogCategories({category, onCategory, desktop, children}: {
  children?: React.ReactNode;
  desktop: boolean;
  category: Category; onCategory: (id: Category) => void;
}) {
  return <View style={s.tiles}>{categories.map(([id, title, icon]) =>
      <Pressable key={title} accessibilityRole="button" accessibilityLabel={title}
        accessibilityState={{selected: category === id}} onPress={() => onCategory(id)}
        style={[s.tile, desktop && s.wideTile, category === id && s.selected]}>
        <Feather name={icon} color={palette.ink} size={22} />
        <View style={{flexShrink: 1, minHeight: 32, justifyContent: 'center'}}><Text numberOfLines={2} style={s.label}>{title}</Text></View>
      </Pressable>)}{children}</View>;
}

export function RecentViews({viewerId, api, onOpen, onCollection}: Actions & {
  viewerId?: string; api: Api; onCollection: (list: Collection) => void;
}) {
  const [items, setItems] = useState<Listing[]>([]);
  useEffect(() => {
    let active = true;
    void viewedIds(viewerId).then(async ids => {
      if (!ids.length) return;
      const rows = await api<Listing[]>('/documents/viewed?ids=' + ids.map(encodeURIComponent).join(','));
      if (active) setItems(rows);
    }).catch(() => {});
    return () => { active = false; };
  }, [api, viewerId]);
  if (!items.length) return null;
  return <View style={{gap: 12, marginVertical: 5}}>
    <View style={s.byline}>
      <Text accessibilityRole="header" style={[s.heading, {flex: 1}]}>Đã xem gần đây</Text>
      <SeeAll label="đã xem gần đây" onPress={() => onCollection({title: 'Đã xem gần đây', items})} />
    </View>
    {items.slice(0, 2).map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Xem lại ' + item.title}
      style={s.row} onPress={() => onOpen(item)}>
      <View style={s.shadow}><BookCover doc={item} compact /></View>
      <View style={s.info}>
        <Text documentTitle numberOfLines={2} style={s.name}>{item.title}</Text>
        <Text numberOfLines={1} style={s.meta}>{item.owner?.name || item.subject} · {item.type === 'digital' ?
          item.fileFormat?.toUpperCase() || 'PDF' : item.category === bookListingCategory ? 'Giáo trình' : item.category || 'Sách'}</Text>
      </View>
      <View style={{maxWidth: '37%'}}><PriceBadge item={item} /></View>
    </Pressable>)}
  </View>;
}

export function ListingTile({ item, outside, onOpen, desktopWidth, label, ...bookmark }: BookmarkProps & {
  desktopWidth?: number; label?: string; item: Listing; outside: boolean; onOpen: () => void;
}) {
  const rating = item.ownerRating;
  const rated = typeof rating === 'number' && Number.isFinite(rating) && rating > 0;
  return <View style={[s.card,!!desktopWidth && {width:desktopWidth >= 1360 ? '18.9%' : desktopWidth >= 1120 ? '23.9%' : '32.4%'}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={label || item.title} onPress={onOpen} style={[s.cover,!!desktopWidth && {aspectRatio:1.19}]}>
      <BookCover doc={item} grid />
    </Pressable>
    <Pressable accessible={false} onPress={onOpen} style={s.cardBody}>
      <Text documentTitle numberOfLines={2} style={[s.name, {minHeight: 40}]}>{item.title}</Text>
      <View style={s.byline}>
        <Text numberOfLines={1} style={[s.meta, {flex: 1}]}>{item.owner?.name || item.subject}</Text>
        <View style={s.rating} accessible accessibilityLabel={rated ? 'Uy tín người đăng ' + rating + ' trên 5' : 'Chưa có đánh giá'}>
          <Ionicons name={rated ? 'star' : 'star-outline'} color={palette.launch} size={14} />
          <Text style={s.meta}>{rated ? rating.toFixed(1).replace('.', ',') : '—'}</Text>
        </View>
      </View>
      <Text numberOfLines={2} style={s.meta}>{item.owner?.school?.trim() || 'Chưa cập nhật trường'}</Text>
      {outside && <Text numberOfLines={1} style={s.meta}>Ngoài vùng · {item.owner?.region}</Text>}
    </Pressable>
    <View style={s.footer}>
      <View style={{flex: 1}}><PriceBadge item={item} /></View>
      <Pressable accessibilityRole="button" accessibilityLabel={(bookmark.saved ? 'Bỏ lưu ' : 'Lưu ') + item.title}
        accessibilityState={{selected: bookmark.saved}} disabled={bookmark.busy} onPress={bookmark.onSave} style={s.save}>
        <Ionicons name={bookmark.saved ? 'bookmark' : 'bookmark-outline'} size={18} color={palette.ink} />
      </Pressable>
    </View>
  </View>;
}

const s = StyleSheet.create({
  banner: { backgroundColor: palette.accent, borderRadius: 23, minHeight: 161, padding: 19, paddingRight: '40%', overflow: 'hidden', gap: 4 },
  stack: { position: 'absolute', width: '43%', height: '86%', bottom: -5, right: -6 },
  tag: { fontSize: 12, color: '#443614' },
  title: { fontSize: 20, lineHeight: 26, color: palette.ink },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 'auto', paddingTop: 6 },
  link: { fontSize: 14, color: palette.ink, fontWeight: '600' },
  tiles: { flexDirection: 'row', gap: 7 },
  wideTile: { flexDirection: 'row', minHeight: 50, paddingTop: 0, gap: 9, borderRadius: 14 },
  tile: { backgroundColor: palette.surface, flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 78, paddingTop: 11, gap: 5, borderRadius: 19, borderWidth: 1, borderColor: palette.line },
  label: { fontSize: 12, color: palette.ink, textAlign: 'center', fontWeight: '500' },
  selected: { backgroundColor: palette.accent, borderColor: palette.accent },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { color: palette.ink, fontSize: 18, fontWeight: '700' },
  info: { flex: 1, gap: 4 },
  card: { width: '48.4%', borderRadius: 16, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff', overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 1.09, backgroundColor: palette.search, overflow: 'hidden' },
  cardBody: { flexGrow: 1, paddingTop: 8, paddingHorizontal: 9, gap: 3 },
  footer: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingVertical: 3 },
  save: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  shadow: { boxShadow: '0 5px 10px #0002', borderRadius: 8 },
  byline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  name: { color: palette.ink, fontSize: 15, lineHeight: 20 },
  meta: { color: palette.muted, fontSize: 12, lineHeight: 17 },
});
