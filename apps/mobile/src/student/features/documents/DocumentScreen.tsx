import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Listing, PublicUser } from '../../../../../../packages/contracts';
import { Avatar, BookCover, Button } from '../../ui';
import { styles } from '../../styles';
import { price } from '../../models';

export function DocumentScreen({ page, desktop, doc, viewerRegion, own, saved, onOpenPdf, onStudy, onBook, onChat, onSave, onReport, onProfile, onBackToDetail, onHome }: {
  page: 'detail' | 'pdfOpened'; desktop: boolean; doc: Listing; viewerRegion: string; own: boolean; saved: boolean;
  onOpenPdf: () => void; onStudy: () => void; onBook: () => void; onChat: (owner: PublicUser, doc: Listing) => void;
  onSave: () => void; onReport: () => void; onProfile: (owner: PublicUser) => void; onBackToDetail: () => void; onHome: () => void;
}) {
  const digital = doc.type === 'digital';
  const outside = !digital && !!doc.owner?.region && viewerRegion !== doc.owner.region;
  const read = digital && doc.studyAvailable;
  if (page === 'detail') return <View style={desktop ? styles.webSplit : styles.detailStack}>
    <View style={[styles.detailStack, desktop && styles.webPrimary]}>
      <View style={detail.header}><BookCover doc={doc} large />
        <View style={styles.flex}>
          <Text style={[detail.tag, digital && detail.pdfTag]}>{digital ? 'PDF miễn phí' : doc.type === 'points' ? 'Đổi điểm' : 'Bản in bán'}</Text>
          <Text accessibilityRole="header" style={styles.detailTitle}>{doc.title}</Text>
          <Text style={styles.small}>{doc.subject}</Text>
          <Text style={detail.price}>{price(doc)}</Text>
        </View>
      </View>
      <View style={styles.detailPanel}>
        <Text style={styles.bold}>{digital ? 'Nội dung tài liệu' : 'Tình trạng bản in'}</Text>
        {!!doc.condition && <Text style={detail.condition}>{doc.condition}</Text>}
        <Text style={styles.body}>{doc.description}</Text>
      </View>
      {!digital && <View style={[detail.scope, outside && detail.scopeLocked]}>
        <Ionicons name={outside ? 'lock-closed-outline' : 'location-outline'} size={20} color={outside ? '#95520E' : '#1B7F5A'} />
        <View style={styles.flex}><Text style={styles.bold}>Giao nhận nội vùng{doc.owner?.region ? ' · ' + doc.owner.region : ''}</Text>
          {outside && <Text style={styles.small}>Chỉ người dùng cùng vùng mới đặt lịch cho bản in này.</Text>}</View>
      </View>}
    </View>
    <View style={[styles.detailStack, desktop && styles.webSecondary]}>
      {doc.owner && <Pressable accessibilityRole="button" accessibilityLabel={'Xem hồ sơ ' + doc.owner.name} style={detail.seller} onPress={() => onProfile(doc.owner)}>
        <Avatar user={doc.owner} />
        <View style={styles.flex}><Text style={styles.small}>{digital ? 'Chia sẻ bởi' : 'Người đăng'}</Text>
          <Text style={styles.bold}>{doc.owner.name}</Text><Text style={styles.small}>{doc.owner.school}</Text></View>
        <Ionicons name="chevron-forward" size={17} color="#1B7F5A" />
      </Pressable>}
      {digital ? <>
        {read && <Button caption="Đọc cùng Study Copilot" onPress={onStudy} />}
        <Button caption="Mở PDF miễn phí" alt={read} onPress={onOpenPdf} />
      </> : doc.owner && !own && <>
        <Button caption="Chat riêng 1-1" alt onPress={() => onChat(doc.owner, doc)} />
        <Button caption={doc.fulfilled ? 'Đã giao nhận' : outside ? 'Đặt hẹn chỉ trong nội vùng' : doc.type === 'sale' ? 'Đặt mua & giao nhận' : 'Đổi điểm & hẹn nhận'}
          disabled={!!doc.fulfilled || outside} onPress={onBook} />
      </>}
      <View style={styles.wrap}>
        <Button caption={saved ? 'Bỏ lưu tài liệu' : 'Lưu tài liệu'} alt onPress={onSave} />
        <Button caption="Báo cáo tài liệu" alt onPress={onReport} />
      </View>
    </View>
  </View>;
  return <>
    <View style={styles.hero}><Ionicons name="document-text-outline" size={44} color="#203448" /><Text style={styles.heading}>{doc.title}</Text><Text style={styles.small}>Tệp được mở bằng trình xem PDF của thiết bị.</Text></View>
    <Button caption="Về chi tiết tài liệu" onPress={onBackToDetail} />
    <Button caption="Tiếp tục khám phá" onPress={onHome} alt />
  </>;
}


const detail = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderWidth: 1,
    borderColor: '#DAE9E1', borderRadius: 15, backgroundColor: '#fff' },
  tag: { alignSelf: 'flex-start', marginBottom: 5, borderRadius: 12, backgroundColor: '#E6F4EE', paddingVertical: 3,
    paddingHorizontal: 7, color: '#1B7F5A', fontSize: 11, fontWeight: '800' },
  pdfTag: { color: '#0D7490', backgroundColor: '#E0F2FE' },
  price: { color: '#1B7F5A', fontWeight: '900', fontSize: 17, marginTop: 6 },
  condition: { color: '#95520E', fontWeight: '700', paddingVertical: 4 },
  scope: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E6F4EE', borderRadius: 13, padding: 11 },
  scopeLocked: { backgroundColor: '#FEF3C7' },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#fff', borderRadius: 13, padding: 11,
    borderColor: '#DAE9E1', borderWidth: 1 },
});
