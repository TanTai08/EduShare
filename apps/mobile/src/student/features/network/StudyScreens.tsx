import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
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
import { PdfPreview } from './PdfPreview';
import { WordLayout } from './WordLayout';

type TextDocument = { pageCount: number; pages: { page: number; text: string }[] };
type Study = { summary: string[]; mode: string; pageCount: number; quiz: { question: string; options: string[] }[] };
type Answer = { mode: string; answer: string; sources: { page: number; excerpt: string }[] };
type Grade = { score: number; awarded: boolean; results: { correct: boolean; answer: number; explanation: string; page: number }[] };
export function StudyScreen({ api, doc, signedIn, onSignIn, onProfile, onReport, fullReader, onFullReader }: {
  api: Api; doc: Listing; signedIn: boolean; onSignIn: () => void; onProfile: (owner: PublicUser) => void; onReport: () => void;
  fullReader: boolean; onFullReader: (open: boolean) => void;
}) {
  const action = useAction();
  const [tab, setTab] = useState<'reader' | 'summary' | 'quiz' | 'ask'>('reader');
  const [page, setPage] = useState(1);
  const [originalLayout, setOriginalLayout] = useState(true);
  const [requestedPage, setRequestedPage] = useState('');
  const fullScroll = useRef<ScrollViewInstance>(null);
  const wordTarget = useRef<number | null>(null);
  const [question, ask] = useState('');
  const [answer, setAnswer] = useState<Answer>();
  const [answers, choose] = useState<Record<number, number>>({});
  const [grade, setGrade] = useState<Grade>();
  const supported = !!doc.studyAvailable && doc.status === 'approved';
  const studyPath = '/study/' + doc.id;
  const docx = doc.fileFormat === 'docx';
  const word = useFeature<TextDocument>(api, supported && docx && !originalLayout ? studyPath + '/text-pages' : '');
  const info = useFeature<{ pageCount: number }>(api, supported && !docx && !doc.pdfPageCount ? studyPath + '/page-count' : '');
  const study = useFeature<Study>(api, supported && signedIn && (tab === 'summary' || tab === 'quiz') ? studyPath : '');
  const pageCount = docx ? word.data?.pageCount || study.data?.pageCount : doc.pdfPageCount || info.data?.pageCount;
  const lastPage = Math.min(150, pageCount || 1);
  const jumpPage = Number(requestedPage);
  const canJump = /^\d+$/.test(requestedPage) && jumpPage >= 1 && jumpPage <= lastPage;
  function openPage(number: number) {
    setPage(number);
    setRequestedPage('');
    setTab('reader');
    if (docx) {
      setOriginalLayout(false);
      wordTarget.current = number;
      onFullReader(true);
    }
  }
  const pdfReader = <>
    <View style={studyStyles.readerToolbar}>
      <View style={studyStyles.pageControls}>
        <Button caption="Trang trước" alt disabled={page <= 1} onPress={() => openPage(page - 1)} />
        <Text accessibilityLiveRegion="polite" style={studyStyles.readerText}>Trang {page}{pageCount ? ' / ' + pageCount : ''}</Text>
        <Button caption="Trang sau" alt disabled={page >= lastPage} onPress={() => openPage(page + 1)} />
      </View>
      <View style={studyStyles.jumpControls}>
        {lastPage > 1 && <>
          <TextInput accessibilityLabel="Số trang cần mở" placeholder="Số trang" keyboardType="number-pad" returnKeyType="go"
            value={requestedPage} onChangeText={setRequestedPage} maxLength={3} onSubmitEditing={() => { if (canJump) openPage(jumpPage); }}
            style={studyStyles.pageInput} />
          <Button caption="Đến trang" alt disabled={!canJump} onPress={() => openPage(jumpPage)} />
        </>}
        {!fullReader && <Pressable accessibilityRole="button" accessibilityLabel="Toàn màn hình" style={studyStyles.expand}
          onPress={() => onFullReader(true)}>
          <Ionicons name="expand-outline" size={15} color="#135B48" />
          <Text style={studyStyles.expandText}>Toàn màn hình</Text>
        </Pressable>}
      </View>
      {!!info.error && <View style={studyStyles.panel}>
        <Text accessibilityRole="alert" style={styles.notice}>{info.error}</Text>
        <Button caption="Thử lại số trang" alt onPress={info.refresh} />
      </View>}
    </View>
    <PdfPreview key={page} page={page} image={endpoint + studyPath + '/pages/' + page} />
  </>;
  const wordReader = <>
    {word.loading && <View style={studyStyles.readerState}>
      <ActivityIndicator accessibilityLabel="Đang tải văn bản" color="#177B5F" />
      <Text style={styles.small}>Đang tải văn bản…</Text>
    </View>}
    {!!word.error && <View style={studyStyles.panel}>
      <Text accessibilityRole="alert" style={styles.notice}>{word.error}</Text>
      <Button caption="Tải lại văn bản" alt onPress={word.refresh} />
    </View>}
    {word.data?.pages.map(section => <View key={section.page} style={studyStyles.wordPage} collapsable={false} onLayout={({ nativeEvent }) => {
      if (!fullReader || section.page !== wordTarget.current) return;
      wordTarget.current = null;
      const offset = nativeEvent.layout.y;
      requestAnimationFrame(() => fullScroll.current?.scrollTo({ y: offset, animated: false }));
    }}>
      <Text style={studyStyles.wordPageNumber}>Trang {section.page} / {word.data?.pageCount}</Text>
      {!!section.text && <Text selectable style={studyStyles.wordText}>{section.text}</Text>}
    </View>)}
  </>;
  const reader = docx ? wordReader : pdfReader;
  const showWordLayout = docx && originalLayout;
  const wordMode = docx && <View style={studyStyles.modeRow}>
    <Button caption={originalLayout ? 'Đọc văn bản' : 'Xem bố cục Word'} alt
      onPress={() => setOriginalLayout(value => !value)} />
  </View>;
  const wordUrl = endpoint + studyPath + '/word-view';
  return <>
    <View style={studyStyles.header}>
      {supported ? <Pressable accessibilityRole="button" accessibilityLabel="Xem trang đầu tài liệu"
        onPress={() => { if (docx) setOriginalLayout(true); else openPage(1); onFullReader(true); }}>
        <BookCover doc={doc} />
      </Pressable> : <BookCover doc={doc} />}
      <View style={styles.flex}>
        <Text style={studyStyles.pdfLabel}>Tài liệu số{pageCount ? ' · ' + pageCount + ' trang' : ''} · Miễn phí</Text>
        <Text accessibilityRole="header" style={studyStyles.title}>{doc.title}</Text>
        {doc.owner && <Pressable accessibilityRole="button" accessibilityLabel={'Xem hồ sơ ' + doc.owner.name}
          style={studyStyles.author} onPress={() => onProfile(doc.owner)}>
          <Text style={[styles.small, styles.flex]}>Chia sẻ bởi <Text style={studyStyles.owner}>{doc.owner.name}</Text></Text>
          <Ionicons name="chevron-forward" size={15} color="#0D7490" />
        </Pressable>}
      </View>
    </View>
    {!supported && <View style={studyStyles.excerptCard}>
      <Text style={styles.bold}>Nội dung tài liệu</Text>
      <Text style={styles.body}>{doc.description}</Text>
    </View>}
    {supported && <>
    <View accessibilityRole="tablist" style={studyStyles.tabs}>
      {([
        ['reader', 'Đọc tài liệu', 'book-outline'], ['summary', 'Tóm tắt AI', 'sparkles-outline'],
        ['quiz', 'Ôn Quiz AI', 'create-outline'], ['ask', 'Hỏi đáp AI', 'chatbubble-outline'],
      ] as const).map(([item, label, icon]) => <Pressable key={item} accessibilityRole="tab" accessibilityLabel={label}
        accessibilityState={{ selected: tab === item }} aria-selected={tab === item} onPress={() => setTab(item)}
        style={[studyStyles.tab, tab === item && studyStyles.tabActive]}>
        <Ionicons name={icon} size={14} color={tab === item ? '#fff' : '#135B48'} />
        <Text style={[studyStyles.tabText, tab === item && studyStyles.tabTextActive]}>{label}</Text>
      </Pressable>)}
    </View>
    {!signedIn && tab !== 'reader' && <View style={studyStyles.panel}>
      <Text style={styles.body}>Đăng nhập để sử dụng AI học tập trên tài liệu này.</Text>
      <Button caption="Đăng nhập" onPress={onSignIn} />
    </View>}
    {tab === 'reader' && !fullReader && <>
      {wordMode}
      {showWordLayout ? <WordLayout url={wordUrl} expanded={false} /> : reader}
    </>}
    {fullReader && <Modal visible animationType="fade" onRequestClose={() => onFullReader(false)}>
      <SafeAreaView style={studyStyles.fullReader}>
        <View style={studyStyles.fullHeader}>
          <Text numberOfLines={1} style={[studyStyles.title, styles.flex]}>{doc.title}</Text>
          {wordMode}
          <Button caption="Đóng" alt onPress={() => { setTab('reader'); onFullReader(false); }} />
        </View>
        {showWordLayout ? <WordLayout url={wordUrl} expanded /> :
          <ScrollView ref={fullScroll} contentContainerStyle={studyStyles.fullContent} keyboardShouldPersistTaps="handled">{reader}</ScrollView>}
      </SafeAreaView>
    </Modal>}
    {(tab === 'summary' || tab === 'quiz') && study.loading && <Text>Đang chuẩn bị nội dung học tập…</Text>}
    {(tab === 'summary' || tab === 'quiz') && study.error && <View style={styles.panel}>
      <Text style={styles.notice}>{study.error}</Text><Button caption="Thử lại" alt onPress={study.refresh} />
    </View>}
    {signedIn && <>
      {tab === 'summary' && study.data && <View style={studyStyles.panel}>
        <Text style={styles.heading}>{study.data.mode === 'gemini' ? 'Tóm tắt TL;DR' : 'Trích đoạn tài liệu'}</Text>
        {study.data.summary.map((line, index) => <Text key={index} style={styles.body}>• {line}</Text>)}
      </View>}
      {tab === 'ask' && <View style={studyStyles.panel}>
        <Text style={styles.heading}>Hỏi đáp theo trang</Text>
        <Field label="Câu hỏi về tài liệu" value={question} change={ask} maxLength={1000} />
        <Button caption={action.busy ? 'Đang xử lý…' : 'Hỏi Study Copilot'} disabled={action.busy || !question.trim()}
          onPress={() => void action.run(async () => setAnswer(await api<Answer>('/study/' + doc.id + '/ask', 'POST', { question })))} />
        {answer && <><Text style={styles.body}>{answer.answer}</Text>
          {answer.sources.map(source => <View key={source.page} style={styles.panel}>
            <Button caption={'Xem trang ' + source.page} alt onPress={() => {
              openPage(source.page);
            }} />
            <Text style={styles.small}>{source.excerpt}</Text>
          </View>)}</>}
      </View>}
      {tab === 'quiz' && study.data && <View style={studyStyles.panel}>
        <Text style={styles.heading}>Quiz ôn thi · 3 câu</Text>
        {!study.data.quiz.length && <Text style={styles.body}>Quiz sẽ có khi Gemini được cấu hình và xử lý tài liệu này.</Text>}
        {study.data.quiz.map((item, index) => <View key={index} style={styles.panel}>
          <Text style={styles.bold}>{index + 1}. {item.question}</Text>
          {item.options.map((option, optionIndex) => <Button key={optionIndex} caption={option} alt={answers[index] !== optionIndex}
            disabled={!!grade || action.busy} onPress={() => choose(values => ({ ...values, [index]: optionIndex }))} />)}
          {grade && <><Text style={styles.body}>{grade.results[index].correct ? 'Đúng' : 'Đáp án: ' + item.options[grade.results[index].answer]} · {grade.results[index].explanation}</Text>
            <Button caption={'Xem trang ' + grade.results[index].page} alt onPress={() => {
              openPage(grade.results[index].page);
            }} /></>}
        </View>)}
        {!!study.data.quiz.length && !grade && <Button caption="Nộp quiz" disabled={action.busy || Object.keys(answers).length !== 3}
          onPress={() => void action.run(async () => setGrade(await api<Grade>('/study/' + doc.id + '/quiz', 'POST', { answers: [answers[0], answers[1], answers[2]] })))} />}
        {grade && <Text style={styles.bold}>Đúng {grade.score}/3 · {grade.awarded ? '+5 EduPoints' : 'Điểm đã nhận trước đó'}</Text>}
      </View>}
    </>}
    {!!action.error && <Text accessibilityRole="alert" style={styles.notice}>{action.error}</Text>}
    </>}
    <Pressable accessibilityRole="button" onPress={onReport} style={studyStyles.report}><Text style={styles.small}>Báo cáo tài liệu</Text></Pressable>
  </>;
}


export function PrintCatalog({ api, onSelect }: { api: Api; onSelect: (item: Listing) => void }) {
  const listings = useFeature<Listing[]>(api, '/documents?scope=national&type=digital');
  const eligible = listings.data?.filter(item => item.studyAvailable && (!item.fileFormat || item.fileFormat === 'pdf'));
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
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', padding: 13,
    borderWidth: 1, borderColor: '#E2ECE7', borderRadius: 17 },
  pdfLabel: { alignSelf: 'flex-start', borderRadius: 12, backgroundColor: '#E0F2FE', paddingVertical: 3,
    paddingHorizontal: 8, color: '#0D7490', fontSize: 11, fontWeight: '800', marginBottom: 4 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '800', color: '#10241B' },
  author: { marginTop: 9, borderTopWidth: 1, borderColor: '#E2ECE7', paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 5 },
  owner: { color: '#0F3D2E', fontWeight: '800' },
  readerToolbar: { gap: 8, padding: 9, borderRadius: 14, borderWidth: 1, borderColor: '#DCE9E4', backgroundColor: '#F2F7F5' },
  readerText: { color: '#0C4A6E', fontSize: 13, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  jumpControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  pageInput: { minWidth: 88, minHeight: 44, paddingHorizontal: 8, textAlign: 'center', backgroundColor: '#fff',
    color: '#10241B', borderColor: '#D6E5E8', borderWidth: 1, borderRadius: 9 },
  excerptCard: { borderRadius: 15, gap: 7, padding: 13, borderWidth: 1, borderColor: '#E2ECE7', backgroundColor: '#fff', boxShadow: '0px 1px 2px #10241b0b' },
  report: { paddingVertical: 7, alignSelf: 'flex-start' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: '#E9F4EF', borderWidth: 1, borderColor: '#D0E6DB', borderRadius: 12 },
  tab: { flex: 1, minWidth: 0, minHeight: 41, paddingHorizontal: 3, justifyContent: 'center', borderRadius: 9 },
  tabActive: { backgroundColor: '#177B5F' },
  tabText: { color: '#0C4A6E', fontSize: 11, textAlign: 'center', fontWeight: '800' },
  tabTextActive: { color: '#fff' },
  panel: { gap: 10, borderRadius: 15, padding: 14, borderColor: '#BAE6FD', borderWidth: 1, backgroundColor: '#F0F9FF' },
  expand: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, paddingHorizontal: 7 },
  expandText: { fontWeight: '700', fontSize: 12, color: '#135B48' },
  fullReader: { flex: 1, backgroundColor: '#F2F7F5' },
  modeRow: { alignSelf: 'flex-end' },
  readerState: { padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  wordPage: { width: '100%', maxWidth: 820, alignSelf: 'center', backgroundColor: '#fff', gap: 10,
    borderWidth: 1, borderColor: '#DCE9E4', borderRadius: 12, paddingHorizontal: 17, paddingVertical: 15 },
  wordPageNumber: { alignSelf: 'flex-end', color: '#526B5F', fontSize: 12 },
  wordText: { color: '#12291F', lineHeight: 26, fontSize: 16 },
  fullHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: '#fff' },
  fullContent: { width: '100%', maxWidth: 1100, alignSelf: 'center', padding: 12, gap: 12 },
  pageControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
});

type Station = { _id: string; name: string; address: string; pagePrice: number; duplexPrice: number; bindingPrice: number; demo?: boolean };
type Order = { _id: string; total: number; pickupCode: string; status: string; doc: string };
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
        <Text style={styles.bold}>{order.status === 'collected' ? 'Đã nhận bản in' : order.status === 'ready' ? 'Sẵn sàng nhận · Mã QR' : 'Trạm đang xử lý · Mã QR'} · {money(order.total)}</Text>
        {order.status !== 'collected' && <><QRCode value={order.pickupCode} size={142} /><Text selectable style={styles.small}>{order.pickupCode}</Text></>}
      </View>)}
  </View>;
}
