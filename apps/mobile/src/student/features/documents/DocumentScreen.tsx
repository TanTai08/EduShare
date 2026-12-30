// Hiển thị chi tiết tài liệu và các thao tác của sinh viên.
import { palette } from '../../palette';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { type Listing, type PublicUser, isPublishedListingType, listingLabels } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { Avatar, BookArt, type BookmarkProps } from '../../ui';
import { styles } from '../../styles';
import { price } from '../../models';
import { useFeature } from '../network/useFeature';

type Reputation = { rating?: number; reviewCount: number; qrDeals: number };
type Icon = React.ComponentProps<typeof Ionicons>['name'];

export function DocumentHeader({ doc, saved, onBack, onSave, busy, onReport }: {
  onReport?: () => void; doc: Listing; saved: boolean; onBack: () => void; onSave: () => void; busy: boolean;
}) {
  return <View style={[styles.siteHeading, detail.navigation]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.siteBack}>
      <Ionicons name="arrow-back" size={18} color={palette.ink} />
    </Pressable>
    <Text accessibilityRole="header" style={styles.siteTitle}>Chi tiết tài liệu</Text>
    {onReport && <Pressable accessibilityRole="button" accessibilityLabel="Báo cáo tài liệu" disabled={busy}
      onPress={onReport} style={styles.siteBack}><Ionicons name="flag-outline" size={17} color={palette.ink} /></Pressable>}
    {doc.type !== 'digital' && !onReport && <View style={styles.siteBackSpacer} />}
    {doc.type === 'digital' && <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Bỏ lưu tài liệu' : 'Lưu tài liệu'}
      accessibilityState={{ selected: saved }} disabled={busy} onPress={onSave} style={styles.siteBack}>
      <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={17} color={palette.ink} />
    </Pressable>}
  </View>;
}

export function DocumentScreen({ actions, wide, doc, api, viewerRegion, onProfile, ...bookmark }: BookmarkProps & {
  actions?: React.ReactNode; wide?: boolean; doc: Listing; api: Api; viewerRegion: string; onProfile: (owner: PublicUser) => void;
}) {
  const owner = doc.owner;
  const points = doc.type === 'points';
  const outside = !!owner?.region && owner.region !== viewerRegion;
  const reputation = useFeature<Reputation>(api, owner?.id && !owner.id.startsWith('sample') ? '/users/' + owner.id + '/reputation' : '').data;
  return <View style={wide ? styles.webSplit : {gap:12}}>
    <View style={wide && {flex:0.86}}>
      <BookArt wide={wide} key={doc.id} doc={doc} {...bookmark} />
    </View>
    <View style={[{gap:12},wide && {flex:1,minWidth:0}]}>
    <View style={detail.card}>
      <View style={styles.row}>
        <Text style={[detail.tag, points && detail.pointsTag]}>{listingLabels[doc.type]}</Text>
        <Text style={[detail.meta, styles.flex]}>{[doc.subject, owner?.region].filter(Boolean).join(' · ')}</Text>
      </View>
      <Text accessibilityRole="header" style={detail.title}>{doc.title}</Text>
      {!doc.fulfilled && !isPublishedListingType(doc.type) && <Text style={styles.small}>Bài dùng hình thức cũ và đã ngừng nhận giao dịch mới.</Text>}
      <View style={[styles.row, detail.priceRow]}>
        <Text style={[detail.price, points && detail.pointsPrice]}>{price(doc)}</Text>
        {reputation?.rating !== undefined && <Text style={detail.meta}>
          <Text style={detail.star}>★ </Text>{reputation.rating.toFixed(1)} ({reputation.reviewCount} đánh giá)
        </Text>}
      </View>
    </View>
    <View style={detail.card}>
      <View style={styles.row}><Ionicons name="clipboard-outline" size={19} color={palette.primary} />
        <Text style={[styles.bold, styles.flex]}>{doc.description ? 'Tình trạng vật lý & mô tả người đăng' : 'Tình trạng bản in'}</Text></View>
      <View style={detail.factRow}>
        <View style={detail.fact}><Text style={detail.meta}>Độ mới sách</Text>
          <Text style={detail.factValue}>{doc.condition || 'Chưa có mô tả'}</Text></View>
        <View style={detail.fact}><Text style={detail.meta}>Danh mục bản in</Text>
          <Text style={detail.factValue}>{doc.category}</Text></View>
      </View>
      {!!doc.description && <Text style={detail.description}>{doc.description}</Text>}
    </View>
    {owner && <Pressable accessibilityRole="button" accessibilityLabel={'Xem hồ sơ ' + owner.name}
      style={[detail.card, detail.seller]} onPress={() => onProfile(owner)}>
      <Avatar user={owner} />
      <View style={styles.flex}>
        <View style={detail.sellerName}><Text style={styles.bold}>{owner.name}</Text>
          {reputation?.rating !== undefined && <Text style={detail.pointsTag}>{reputation.rating.toFixed(1)} ★</Text>}</View>
        <Text style={detail.meta}>{owner.school}</Text>
        <Text style={detail.sellerLink}>{reputation ? reputation.qrDeals + ' giao nhận QR · ' : ''}Xem hồ sơ &amp; đánh giá</Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={palette.primary} />
    </Pressable>}
    {owner?.region && <View style={[detail.scope, outside && detail.scopeLocked]}>
      <Ionicons name={outside ? 'lock-closed-outline' : 'checkmark-circle-outline'} size={20} color={outside ? '#95520E' : palette.primary} />
      <View style={styles.flex}>
        <Text style={styles.bold}>{outside ? 'Giao nhận nội vùng' : 'Cùng khu vực'} · {owner.region}</Text>
        <Text style={detail.meta}>{outside ? 'Bạn cần ở cùng khu vực để đặt lịch nhận bản in.' :
          'Thỏa thuận điểm và giờ nhận sách với người đăng.'}</Text>
      </View>
    </View>}
    {actions}
    </View>
  </View>;
}

export function DocumentActions({ inline, children }: { inline?: boolean; children: React.ReactNode }) {
  if (inline) return <View style={detail.actions}>{children}</View>;
  return <View style={styles.siteFooter}><View style={[styles.siteFooterInner, detail.actions]}>{children}</View></View>;
}

export function DocumentAction({ label, icon, onPress, outline, wide, reader, disabled }: {
  label: string; icon: Icon; onPress: () => void; outline?: boolean; wide?: boolean; reader?: boolean; disabled?: boolean;
}) {
  const tone = outline ? palette.primary : reader ? palette.reader : palette.accent;
  const color = outline ? tone : palette.onAccent;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[detail.action, reader && detail.readerAction, wide && detail.wide, disabled && detail.disabled, { borderColor: tone, backgroundColor: outline ? '#fff' : tone }]}>
    <Ionicons name={icon} size={reader ? 18 : 17} color={color} />
    <Text style={[detail.actionLabel, reader && detail.readerActionLabel, { color }]}>{label}</Text>
  </Pressable>;
}

const detail = StyleSheet.create({
  navigation: { width: '100%', maxWidth: 600, paddingHorizontal: 16, paddingVertical: 8, alignSelf: 'center' },
  card: { borderRadius: 17, gap: 9, padding: 13, borderColor: palette.line, borderWidth: 1, backgroundColor: '#fff',
    boxShadow: '0px 1px 2px #10241b0b' },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, fontWeight: '700', fontSize: 11, color: palette.primary, backgroundColor: palette.tint },
  pointsTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, fontWeight: '700', fontSize: 11, color: '#92520C', backgroundColor: '#FEF2D5' },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '600', color: palette.ink },
  priceRow: { justifyContent: 'space-between', borderTopWidth: 1, borderColor: palette.tint, paddingTop: 9, flexWrap: 'wrap' },
  price: { fontSize: 20, color: palette.primary, fontWeight: '700' },
  pointsPrice: { color: '#A5560B' },
  star: { color: palette.launch },
  meta: { fontSize: 12, lineHeight: 17, color: palette.muted },
  factRow: { flexDirection: 'row', gap: 7 },
  fact: { flex: 1, gap: 4, padding: 9, borderRadius: 11, backgroundColor: palette.search, borderWidth: 1, borderColor: palette.line },
  factValue: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: palette.ink },
  description: { color: palette.ink, fontSize: 14, lineHeight: 21 },
  seller: { flexDirection: 'row', alignItems: 'center' },
  sellerName: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  sellerLink: { color: palette.primary, fontSize: 11, fontWeight: '700', marginTop: 2 },
  scope: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: palette.tint, borderColor: palette.railHover, borderWidth: 1, borderRadius: 13, padding: 11 },
  scopeLocked: { backgroundColor: '#FEF3C7', borderColor: '#F6DFAD' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, minWidth: 0, minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 7,
    paddingVertical: 6, borderWidth: 1, borderRadius: 12 },
  readerAction: { minHeight: 46, gap: 6 },
  readerActionLabel: { fontSize: 13, fontWeight: '700' },
  wide: { flex: 1.45 },
  actionLabel: { fontSize: 12, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  disabled: { opacity: 0.54 },
});
