// Hiển thị các hàng tài liệu trong bộ sưu tập.
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Listing } from '../../../../../../packages/contracts';
import { Text } from '../../../components/Typography';
import { price } from '../../models';
import { palette } from '../../palette';
import { BookCover } from '../../ui';

export type Collection =
  | { title: 'Dành cho bạn'; items: Listing[]; batch?: string }
  | { title: 'Đã xem gần đây'; items: Listing[] }
  | { title: 'Tài liệu mới' };

export function PriceBadge({ item }: { item: Listing }) {
  return <Text style={s.badge}>{price(item)}</Text>;
}

export function SeeAll({label, onPress}: {label: string; onPress: () => void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={'Xem tất cả ' + label}
    hitSlop={8} onPress={onPress} style={{flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 32}}>
    <Text style={{fontSize: 12, fontWeight: '500', color: palette.goldInk}}>Xem tất cả</Text>
    <Ionicons name="chevron-forward" size={13} color={palette.goldInk} />
  </Pressable>;
}

export function SellerRating({ rating }: {rating?: number}) {
  const score = typeof rating === 'number' && Number.isFinite(rating) && rating > 0
    ? rating.toFixed(1).replace('.', ',') : '';
  return <View style={s.rating} accessible accessibilityLabel={score ? 'Uy tín người đăng ' + score + ' trên 5' : 'Chưa đánh giá'}>
    <Ionicons name={score ? 'star' : 'star-outline'} size={15} color={palette.launch} />
    <Text style={s.score}>{score || 'Chưa đánh giá'}</Text>
  </View>;
}

export function SellerLocation({item}: {item: Listing}) {
  return <>
    <View style={s.line}><Ionicons name="school-outline" color={palette.muted} size={15} />
      <Text style={s.meta}>{item.owner?.school?.trim() || 'Chưa cập nhật trường'}</Text></View>
    <View style={s.line}><Ionicons name="location-outline" color={palette.muted} size={15} />
      <Text style={s.meta}>{item.owner?.region?.trim() || 'Chưa cập nhật khu vực'}</Text></View>
  </>;
}

export function CollectionRows({desktopWidth, items, onOpen}: {desktopWidth?: number; items: Listing[]; onOpen: (item: Listing) => void}) {
  const cardWidth = desktopWidth && desktopWidth >= 1370 ? '32.4%' : '49.3%';
  return <View style={!!desktopWidth && s.grid}>{items.map(item =>
    <Pressable key={item.id} accessibilityRole="button" onPress={() => onOpen(item)}
      accessibilityLabel={desktopWidth ? item.title : undefined}
      style={({pressed}) => [s.row, !!desktopWidth && [s.card,{width:cardWidth}], pressed && {backgroundColor: palette.search}]}>
      <View style={s.art}><BookCover doc={item} /></View>
      <View style={s.body}>
        <View style={s.line}>
          <Text documentTitle numberOfLines={desktopWidth ? 2 : undefined} style={s.title}>{item.title}</Text>
          <Ionicons name="chevron-forward" size={17} color={palette.muted} />
        </View>
        <Text style={s.owner}>{item.owner?.name || 'Người đăng'}</Text>
        <SellerLocation item={item} />
        <View style={s.foot}><PriceBadge item={item} /><SellerRating rating={item.ownerRating} /></View>
      </View>
    </Pressable>
  )}</View>;
}

const s = StyleSheet.create({
  grid: {flexDirection:'row',flexWrap:'wrap',columnGap:'1.3%',rowGap:14},
  card: {borderWidth:1,borderRadius:14,paddingHorizontal:14,backgroundColor:palette.surface},
  row: { flexDirection: 'row', gap: 14, paddingVertical: 16, borderBottomWidth: 1, borderColor: palette.line },
  art: { marginTop: 3, borderRadius: 9, boxShadow: '0 3px 9px #0002', alignSelf: 'flex-start' },
  body: { flex: 1, gap: 5, minWidth: 0 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  title: { flex: 1, fontSize: 15, lineHeight: 21, color: palette.ink },
  owner: { fontWeight: '500', fontSize: 13, color: palette.ink },
  meta: { flex: 1, fontSize: 12, lineHeight: 17, color: palette.muted },
  foot: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 9, marginTop: 4 },
  badge: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 12, overflow: 'hidden',
    fontSize: 13, lineHeight: 19, fontWeight: '600', paddingHorizontal: 11, paddingVertical: 5,
    backgroundColor: palette.tint, color: palette.ink },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  score: { fontSize: 12, fontWeight: '600', color: palette.ink },
});
