import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type Listing, type PublicUser, isPublishedListingType, listingLabels } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { Avatar, BookCover, Button } from '../../ui';
import { styles } from '../../styles';
import { price } from '../../models';
import { useFeature } from '../network/useFeature';

type Reputation = { rating?: number; reviewCount: number; qrDeals: number };
type Icon = React.ComponentProps<typeof Ionicons>['name'];

export function DocumentHeader({ doc, saved, onBack, onSave, busy }: {
  doc: Listing; saved: boolean; onBack: () => void; onSave: () => void; busy: boolean;
}) {
  const titles = { digital: doc.fileFormat === 'doc' || doc.fileFormat === 'docx' ? 'Tài liệu Word' : 'Tài liệu PDF & AI Học tập', sale: 'Chi tiết tài liệu bán', points: 'Chi tiết bản in đổi điểm',
    barter: 'Chi tiết sách đổi 1-1', gift: 'Chi tiết tài liệu tặng' };
  const title = titles[doc.type];
  return <View style={[styles.siteHeading, detail.navigation]}>
    <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.siteBack}>
      <Ionicons name="arrow-back" size={18} color="#0F3D2E" />
    </Pressable>
    <Text accessibilityRole="header" style={styles.siteTitle}>{title}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Bỏ lưu tài liệu' : 'Lưu tài liệu'}
      accessibilityState={{ selected: saved }} disabled={busy} onPress={onSave} style={styles.siteBack}>
      <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={17} color="#0F3D2E" />
    </Pressable>
  </View>;
}

export function DocumentScreen({ doc, api, viewerRegion, onReport, onProfile }: {
  doc: Listing; api: Api; viewerRegion: string; onReport: () => void; onProfile: (owner: PublicUser) => void;
}) {
  const owner = doc.owner;
  const coverSource = doc.coverSource;
  const hasCover = !!doc.cover?.trim();
  const points = doc.type === 'points';
  const outside = !!owner?.region && owner.region !== viewerRegion;
  const reputation = useFeature<Reputation>(api, owner?.id && !owner.id.startsWith('sample') ? '/users/' + owner.id + '/reputation' : '').data;
  return <>
    <View style={detail.card}>
      <View style={detail.coverStage}>
        <BookCover doc={doc} large />
        {hasCover && coverSource ? <Text accessibilityRole="link" style={[detail.coverLabel, detail.coverLink]}
          onPress={() => void Linking.openURL(coverSource).catch(() => {})}>Xem nguồn ảnh</Text> :
          <Text style={detail.coverLabel}>{hasCover && !doc.coverIllustration ? 'Ảnh bìa do người đăng cung cấp' : 'Ảnh minh họa'}</Text>}
      </View>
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
      <View style={styles.row}><Ionicons name="clipboard-outline" size={19} color="#1B7F5A" />
        <Text style={[styles.bold, styles.flex]}>Tình trạng vật lý &amp; Mô tả người đăng</Text></View>
      <View style={detail.factRow}>
        <View style={detail.fact}><Text style={detail.meta}>Độ mới sách</Text>
          <Text style={detail.factValue}>{doc.condition || 'Chưa có mô tả'}</Text></View>
        <View style={detail.fact}><Text style={detail.meta}>Danh mục bản in</Text>
          <Text style={detail.factValue}>{doc.category}</Text></View>
      </View>
      <Text style={detail.description}>{doc.description}</Text>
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
      <Ionicons name="chevron-forward" size={17} color="#1B7F5A" />
    </Pressable>}
    {owner?.region && <View style={[detail.scope, outside && detail.scopeLocked]}>
      <Ionicons name={outside ? 'lock-closed-outline' : 'checkmark-circle-outline'} size={20} color={outside ? '#95520E' : '#1B7F5A'} />
      <View style={styles.flex}>
        <Text style={styles.bold}>{outside ? 'Giao nhận nội vùng' : 'Cùng khu vực'} · {owner.region}</Text>
        <Text style={detail.meta}>{outside ? 'Bạn cần ở cùng khu vực để đặt lịch nhận bản in.' :
          'Thỏa thuận điểm và giờ nhận sách với người đăng.'}</Text>
      </View>
    </View>}
    <Pressable accessibilityRole="button" onPress={onReport} style={detail.report}><Text style={detail.meta}>Báo cáo tài liệu</Text></Pressable>
  </>;
}

export function OpenedPdf({ doc, onBack, onHome }: { doc: Listing; onBack: () => void; onHome: () => void }) {
  return <>
    <View style={styles.hero}><Ionicons name="document-text-outline" size={44} color="#0D7490" />
      <Text style={styles.heading}>{doc.title}</Text><Text style={styles.small}>Tệp đã được mở hoặc chuyển tới trình tải tệp của thiết bị.</Text></View>
    <Button caption="Về chi tiết tài liệu" onPress={onBack} />
    <Button caption="Tiếp tục khám phá" onPress={onHome} alt />
  </>;
}

export function DocumentActions({ children }: { children: React.ReactNode }) {
  return <View style={styles.siteFooter}><View style={[styles.siteFooterInner, detail.actions]}>{children}</View></View>;
}

export function DocumentAction({ label, icon, onPress, outline, blue, wide, disabled }: {
  label: string; icon: Icon; onPress: () => void; outline?: boolean; blue?: boolean; wide?: boolean; disabled?: boolean;
}) {
  const tone = blue ? '#0D7490' : '#1B7F5A';
  const color = outline ? tone : '#fff';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[detail.action, wide && detail.wide, disabled && detail.disabled, { borderColor: tone, backgroundColor: outline ? '#fff' : tone }]}>
    <Ionicons name={icon} size={17} color={color} />
    <Text style={[detail.actionLabel, { color }]}>{label}</Text>
  </Pressable>;
}

const detail = StyleSheet.create({
  navigation: { width: '100%', maxWidth: 600, paddingHorizontal: 16, paddingVertical: 8, alignSelf: 'center' },
  card: { borderRadius: 17, gap: 9, padding: 13, borderColor: '#DAE9E1', borderWidth: 1, backgroundColor: '#fff',
    boxShadow: '0px 1px 2px #10241b0b' },
  coverStage: { borderRadius: 12, backgroundColor: '#EFF5F1', alignItems: 'center', justifyContent: 'center', paddingVertical: 15, gap: 8 },
  coverLabel: { fontSize: 10, color: '#35594A', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10, borderWidth: 1,
    borderColor: '#DAE9E1', backgroundColor: '#fff' },
  coverLink: { color: '#1B7F5A', textDecorationLine: 'underline' },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, fontWeight: '800', fontSize: 11, color: '#1B7F5A', backgroundColor: '#E6F4EE' },
  pointsTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, fontWeight: '700', fontSize: 11, color: '#92520C', backgroundColor: '#FEF2D5' },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '800', color: '#10241B' },
  priceRow: { justifyContent: 'space-between', borderTopWidth: 1, borderColor: '#EEF4F0', paddingTop: 9, flexWrap: 'wrap' },
  price: { fontSize: 20, color: '#1B7F5A', fontWeight: '900' },
  pointsPrice: { color: '#A5560B' },
  star: { color: '#A9650B' },
  meta: { fontSize: 12, lineHeight: 17, color: '#526B5F' },
  factRow: { flexDirection: 'row', gap: 7 },
  fact: { flex: 1, gap: 4, padding: 9, borderRadius: 11, backgroundColor: '#F4F8F5', borderWidth: 1, borderColor: '#E2ECE7' },
  factValue: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: '#0F3D2E' },
  description: { color: '#10241B', fontSize: 14, lineHeight: 21 },
  seller: { flexDirection: 'row', alignItems: 'center' },
  sellerName: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  sellerLink: { color: '#1B7F5A', fontSize: 11, fontWeight: '700', marginTop: 2 },
  scope: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: '#E6F4EE', borderColor: '#BFE2D2', borderWidth: 1, borderRadius: 13, padding: 11 },
  scopeLocked: { backgroundColor: '#FEF3C7', borderColor: '#F6DFAD' },
  report: { paddingVertical: 7, alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, minWidth: 0, minHeight: 43, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 7,
    paddingVertical: 6, borderWidth: 1, borderRadius: 12 },
  wide: { flex: 1.45 },
  actionLabel: { fontSize: 12, fontWeight: '800', textAlign: 'center', flexShrink: 1 },
  disabled: { opacity: 0.54 },
});
