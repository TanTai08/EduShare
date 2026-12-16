import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { bookListingCategory, pdfListingCategory, type Listing } from '../../../../../../packages/contracts';
import { Text } from '../../../components/Typography';
import type { Api } from '../../../services/api';
import { price } from '../../models';
import { palette } from '../../palette';
import { BookCover } from '../../ui';
import { useFeature } from '../network/useFeature';

type Actions = {
  onOpen: (item: Listing) => void;
  onCategory: (id: typeof pdfListingCategory | typeof bookListingCategory) => void;
  onWallet: () => void;
  onSaved: () => void;
};

export function MobileShelf({ viewerId, api, suggestion, onOpen, onCategory, onWallet, onSaved }: Actions & {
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
  const tiles = [
    ['file-text', 'Tài liệu số', () => onCategory(pdfListingCategory)],
    ['book-open', 'Giáo trình', () => onCategory(bookListingCategory)],
    ['layers', 'EduPoints', onWallet],
    ['bookmark', 'Đã lưu', onSaved],
  ] as const;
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
    <View style={s.tiles}>{tiles.map(([icon, title, press]) =>
      <Pressable key={title} accessibilityRole="button" accessibilityLabel={title} onPress={press} style={s.tile}>
        <Feather name={icon} color={palette.ink} size={22} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={s.label}>{title}</Text>
      </Pressable>)}</View>
  </>;
}

export function MobileListing({ item, saved, meta, onOpen, onSave }: {
  item: Listing; saved: boolean; meta: string; onOpen: () => void; onSave: () => void;
}) {
  return <View style={s.row}>
    <Pressable accessibilityRole="button" accessibilityLabel={item.title} style={s.body} onPress={onOpen}>
      <BookCover doc={item} compact />
      <View style={s.info}>
        <Text documentTitle numberOfLines={2} style={s.name}>{item.title}</Text>
        <Text numberOfLines={1} style={s.meta}>{item.owner?.name || item.subject} · {item.type === 'digital' ? item.fileFormat?.toUpperCase() || 'PDF' : item.category || 'Sách'}</Text>
        <Text numberOfLines={1} style={s.meta}>{item.ownerRating ? '★ ' + item.ownerRating.toFixed(1) + ' · ' : ''}{meta}</Text>
      </View>
      <Text style={[s.price, item.type === 'points' && {backgroundColor: palette.accent}]}>{price(item)}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={(saved ? 'Bỏ lưu ' : 'Lưu ') + item.title}
      accessibilityState={{selected: saved}} onPress={onSave} style={s.save} hitSlop={4}>
      <Feather name="bookmark" size={18} color={palette.ink} style={saved && s.saved} />
    </Pressable>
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
  tile: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 78, gap: 8, borderRadius: 19, borderWidth: 1, borderColor: palette.line },
  label: { fontSize: 12, color: palette.ink },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  info: { flex: 1, gap: 2 },
  name: { color: palette.ink, fontSize: 15, lineHeight: 20 },
  meta: { color: palette.muted, fontSize: 12, lineHeight: 17 },
  price: { maxWidth: '29%', textAlign: 'center', paddingVertical: 6, paddingHorizontal: 8, backgroundColor: palette.tint,
    color: palette.ink, borderRadius: 15, overflow: 'hidden', fontSize: 11, fontWeight: '500' },
  save: { minHeight: 44, justifyContent: 'center', alignItems: 'flex-end', width: 32 },
  saved: { backgroundColor: palette.accent, borderRadius: 6, padding: 3, overflow: 'hidden' },
});
