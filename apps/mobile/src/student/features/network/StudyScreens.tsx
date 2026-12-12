import { useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import QRCode from 'react-native-qrcode-svg';
import type { Listing, PublicUser } from '../../../../../../packages/contracts';
import { endpoint, type Api } from '../../../services/api';
import { BookCover, Button, Field } from '../../ui';
import { styles } from '../../styles';
import { money } from '../../models';
import { useAction, useFeature } from './useFeature';
import { DocumentViewer } from './DocumentViewer';

type StudySummary = { summary: string[]; mode: string; pageCount: number };

export function StudyScreen({ api, doc, signedIn, onSignIn, onProfile, fullReader, onFullReader }: {
  api: Api; doc: Listing; signedIn: boolean; onSignIn: () => void; onProfile: (owner: PublicUser) => void;
  fullReader: boolean; onFullReader: (open: boolean) => void;
}) {
  const [tab, setTab] = useState<'reader' | 'summary'>('reader');
  const supported = !!doc.studyAvailable && doc.status === 'approved';
  const studyPath = '/study/' + doc.id;
  const study = useFeature<StudySummary>(api, supported && signedIn && tab === 'summary' ? studyPath : '');
  const pageCount = doc.pdfPageCount || study.data?.pageCount;
  const viewerUrl = endpoint + studyPath + '/view';
  const closeReader = () => onFullReader(false);
  const owner = doc.owner;

  return <View style={studyStyles.screen}>
    <View style={studyStyles.header}>
      <BookCover doc={doc} />
      <View style={styles.flex}>
        <Text style={studyStyles.pdfLabel}>Tài liệu số · Miễn phí{pageCount ? ' · ' + pageCount + ' trang' : ''}</Text>
        <Text accessibilityRole="header" style={studyStyles.title}>{doc.title}</Text>
        {owner && <Pressable accessibilityRole="button" accessibilityLabel={'Xem hồ sơ ' + owner.name}
          style={studyStyles.author} onPress={() => onProfile(owner)}>
          <Text style={[studyStyles.authorLabel, styles.flex]} numberOfLines={2}>Chia sẻ bởi <Text style={studyStyles.owner}>{owner.name}</Text></Text>
          <Ionicons name="chevron-forward" size={16} color="#135B48" />
        </Pressable>}
      </View>
    </View>

    {!supported && <ScrollView contentContainerStyle={studyStyles.summary}>
      <View style={studyStyles.excerptCard}>
        <Text style={styles.bold}>Nội dung tài liệu</Text>
        <Text style={styles.body}>{doc.description}</Text>
      </View>
    </ScrollView>}

    {supported && <>
      <View accessibilityRole="tablist" style={studyStyles.tabs}>
        {([
          ['reader', 'Đọc trực tuyến', 'book-outline'],
          ['summary', 'Tóm tắt AI', 'sparkles-outline'],
        ] as const).map(([item, label, icon]) => <Pressable key={item} accessibilityRole="tab" accessibilityLabel={label}
          accessibilityState={{ selected: tab === item }} aria-selected={tab === item} onPress={() => setTab(item)}
          style={[studyStyles.tab, tab === item && studyStyles.tabActive]}>
          <Ionicons name={icon} size={17} color={tab === item ? '#fff' : '#135B48'} />
          <Text style={[studyStyles.tabText, tab === item && studyStyles.tabTextActive]}>{label}</Text>
        </Pressable>)}
      </View>

      {tab === 'reader' ? <View style={studyStyles.reader}>
        <DocumentViewer url={viewerUrl} />
      </View> : <ScrollView style={studyStyles.summaryScroll} contentContainerStyle={studyStyles.summary}>
        {!signedIn && <View style={studyStyles.summaryCard}>
          <Text style={styles.body}>Đăng nhập để xem tóm tắt.</Text>
          <Button caption="Đăng nhập" onPress={onSignIn} />
        </View>}
        {study.loading && <View style={studyStyles.summaryCard}>
          <View style={styles.row}><ActivityIndicator color="#13715A" />
            <Text accessibilityLiveRegion="polite" style={styles.body}>Đang chuẩn bị nội dung tóm tắt…</Text>
          </View>
        </View>}
        {!!study.error && <View style={studyStyles.summaryCard}>
          <Text accessibilityRole="alert" style={styles.notice}>{study.error}</Text>
          <Button caption="Thử lại" alt onPress={study.refresh} />
        </View>}
        {study.data && <View style={studyStyles.summaryCard}>
          <Text accessibilityRole="header" style={styles.heading}>{study.data.mode === 'gemini' ? 'Tóm tắt tài liệu' : 'Trích đoạn tài liệu'}</Text>
          {study.data.summary.map((line, index) => <View key={index} style={studyStyles.summaryLine}>
            <Text style={studyStyles.summaryBullet}>•</Text>
            <Text style={[styles.body, styles.flex]}>{line}</Text>
          </View>)}
        </View>}
      </ScrollView>}

      {fullReader && <Modal visible animationType="fade" onRequestClose={closeReader}>
        <SafeAreaView style={studyStyles.fullReader}>
          <View style={studyStyles.fullHeader}>
            <Text numberOfLines={1} style={[studyStyles.title, styles.flex]}>{doc.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng trình đọc" style={studyStyles.close} onPress={closeReader}>
              <Ionicons name="close-outline" size={24} color="#135B48" />
            </Pressable>
          </View>
          <DocumentViewer url={viewerUrl} />
        </SafeAreaView>
      </Modal>}
    </>}
  </View>;
}

export function PrintCatalog({ api, onSelect }: { api: Api; onSelect: (item: Listing) => void }) {
  const listings = useFeature<Listing[]>(api, '/documents?scope=national&type=digital');
  const eligible = listings.data?.filter(item => item.studyAvailable && !item.sourceFileFormat && (!item.fileFormat || item.fileFormat === 'pdf'));
  return <>
    {listings.loading && <Text style={styles.body}>Đang tải PDF có thể in…</Text>}
    {listings.error && <View style={styles.panel}><Text style={styles.notice}>{listings.error}</Text><Button caption="Thử lại" alt onPress={listings.refresh} /></View>}
    {eligible?.length === 0 && <Text style={styles.body}>Chưa có PDF tải trực tiếp lên EduShare để đặt in.</Text>}
    {eligible?.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => onSelect(item)}
      style={studyStyles.header}><BookCover doc={item} /><View style={styles.flex}>
        <Text style={styles.bold}>{item.title}</Text><Text style={styles.small}>{item.subject}</Text>
      </View><Ionicons name="chevron-forward" size={18} color="#1B7F5A" /></Pressable>)}
  </>;
}

const studyStyles = StyleSheet.create({
  screen: { flex: 1, minHeight: 0, width: '100%', maxWidth: 600, alignSelf: 'center', gap: 12,
    paddingHorizontal: 12, paddingTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: '#fff', padding: 13,
    borderWidth: 1, borderColor: '#DBE8E1', borderRadius: 17 },
  pdfLabel: { alignSelf: 'flex-start', borderRadius: 12, backgroundColor: '#E2F3FA', paddingVertical: 4,
    paddingHorizontal: 8, color: '#14566A', fontSize: 11, fontWeight: '700', marginBottom: 5 },
  title: { fontSize: 19, lineHeight: 24, fontWeight: '800', color: '#10241B' },
  author: { marginTop: 8, borderTopWidth: 1, borderColor: '#E2ECE7', paddingTop: 7, paddingBottom: 3,
    flexDirection: 'row', alignItems: 'center', gap: 5 },
  authorLabel: { color: '#425B55', fontSize: 13, lineHeight: 18 },
  owner: { color: '#0F3D2E', fontWeight: '800' },
  excerptCard: { borderRadius: 15, gap: 7, padding: 13, borderWidth: 1, borderColor: '#E2ECE7', backgroundColor: '#fff' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: '#E9F4EF', borderWidth: 1, borderColor: '#D0E6DB', borderRadius: 14 },
  tab: { flex: 1, minWidth: 0, minHeight: 43, flexDirection: 'row', paddingHorizontal: 6,
    justifyContent: 'center', alignItems: 'center', gap: 7, borderRadius: 10 },
  tabActive: { backgroundColor: '#126C55' },
  tabText: { color: '#135B48', fontSize: 14, textAlign: 'center', fontWeight: '700', flexShrink: 1 },
  tabTextActive: { color: '#fff' },
  reader: { flex: 1, minHeight: 0, borderTopLeftRadius: 13, borderTopRightRadius: 13, overflow: 'hidden',
    borderWidth: 1, borderBottomWidth: 0, borderColor: '#DCE8E2', backgroundColor: '#EDF2F0' },
  summaryScroll: { flex: 1, minHeight: 0 },
  summary: { paddingBottom: 12 },
  summaryCard: { gap: 12, borderRadius: 14, padding: 15, borderColor: '#DCE8E2', borderWidth: 1, backgroundColor: '#fff' },
  summaryLine: { flexDirection: 'row', gap: 8 },
  summaryBullet: { color: '#13715A', fontSize: 15, lineHeight: 23 },
  close: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  fullReader: { flex: 1, backgroundColor: '#F2F7F5' },
  fullHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: '#fff' },
});

type Station = { _id: string; name: string; address: string; pagePrice: number; duplexPrice: number; bindingPrice: number; demo?: boolean };
type Order = { _id: string; total: number; pickupCode?: string; status: string; doc: string };
export function PrintScreen({ api, doc }: { api: Api; doc: Listing }) {
  const stations = useFeature<Station[]>(api, '/print/stations');
  const orders = useFeature<Order[]>(api, '/print/orders');
  const study = useFeature<{ pageCount: number }>(api, '/study/' + doc.id + '/info');
  const action = useAction();
  const [stationId, select] = useState('');
  const [duplex, setDuplex] = useState(true);
  const [binding, setBinding] = useState(false);
  const [points, setPoints] = useState('');
  const [requestId, newRequest] = useState(() => Crypto.randomUUID());
  const [created, setCreated] = useState<Order>();
  const station = stations.data?.find(item => item._id === stationId);
  const estimate = station && study.data ? study.data.pageCount * (duplex ? station.duplexPrice : station.pagePrice) + (binding ? station.bindingPrice : 0) : undefined;
  const discount = /^\d{0,5}$/.test(points) ? Number(points) : -1;
  return <View style={styles.panel}>
    <Text style={styles.heading}>{doc.title}</Text>
    <Text style={styles.body}>Chọn trạm gần trường và cấu hình bản in. Một EduPoint giảm 1.000 đồng.</Text>
    <Button caption="Cập nhật trạng thái đơn" alt onPress={() => { setCreated(undefined); orders.refresh(); }} />
    {stations.loading && <Text>Đang tải trạm in…</Text>}
    {stations.data?.length === 0 && <Text>Chưa có trạm in hoạt động ở khu vực này.</Text>}
    {stations.data?.map(item => <View key={item._id} style={styles.panel}>
      <Button caption={item.name} alt={item._id !== stationId} onPress={() => select(item._id)} />
      <Text style={styles.small}>{item.address}{item.demo ? ' · Trạm mô phỏng' : ''}</Text>
    </View>)}
    {station && <>
      <View style={styles.wrap}><Button caption={duplex ? '✓ In hai mặt' : 'In hai mặt'} alt={!duplex} onPress={() => setDuplex(!duplex)} />
        <Button caption={binding ? '✓ Gáy xoắn + bìa kiếng' : 'Gáy xoắn + bìa kiếng'} alt={!binding} onPress={() => setBinding(!binding)} /></View>
      <Field label="EduPoints muốn dùng" value={points} change={setPoints} maxLength={5} />
      {estimate !== undefined && <Text style={styles.bold}>{study.data?.pageCount} trang · {money(Math.max(0, estimate - Math.max(discount, 0) * 1000))}</Text>}
      <Button caption="Tạo đơn in" disabled={action.busy || estimate === undefined || discount < 0 || discount * 1000 > estimate}
        onPress={() => void action.run(async () => {
          setCreated(await api<Order>('/print/orders', 'POST', { doc: doc.id, station: station._id, duplex, binding, points: discount, requestId }));
          newRequest(Crypto.randomUUID()); orders.refresh();
        })} />
    </>}
    {!!(action.error || stations.error || study.error) && <Text style={styles.notice}>{action.error || stations.error || study.error}</Text>}
    {[...(created ? [created] : []), ...(orders.data ?? []).filter(item => item.doc === doc.id && item._id !== created?._id)].map(order =>
      <View key={order._id} style={styles.panel}>
        <Text style={styles.bold}>{order.status === 'cancelled' ? 'Đã hủy đơn in' : order.status === 'collected' ? 'Đã nhận bản in' : order.status === 'ready' ? 'Sẵn sàng nhận · Mã QR' : 'Trạm đang xử lý · Mã QR'} · {money(order.total)}</Text>
        {order.pickupCode && ['requested', 'ready'].includes(order.status) && <><QRCode value={order.pickupCode} size={142} /><Text selectable style={styles.small}>{order.pickupCode}</Text></>}
      </View>)}
  </View>;
}
