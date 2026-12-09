import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import QRCode from 'react-native-qrcode-svg';
import type { Listing } from '../../../../../../packages/contracts';
import { endpoint, type Api } from '../../../services/api';
import { BookCover, Button, Field } from '../../ui';
import { styles } from '../../styles';
import { money } from '../../models';
import { useAction, useFeature } from './useFeature';
import { PdfPreview } from './PdfPreview';

type Study = { summary: string[]; mode: string; pageCount: number; quiz: { question: string; options: string[] }[] };
type Answer = { mode: string; answer: string; sources: { page: number; excerpt: string }[] };
type Grade = { score: number; awarded: boolean; results: { correct: boolean; answer: number; explanation: string; page: number }[] };
const pdfUrl = (doc: Listing, page?: number) => endpoint + '/documents/' + doc.id + '/pdf' + (page ? '#page=' + page : '');
export function StudyScreen({ api, doc, print }: { api: Api; doc: Listing; print: () => void }) {
  const study = useFeature<Study>(api, '/study/' + doc.id);
  const action = useAction();
  const [tab, setTab] = useState<'reader' | 'summary' | 'quiz' | 'ask'>('reader');
  const [page, setPage] = useState(1);
  const [question, ask] = useState('');
  const [answer, setAnswer] = useState<Answer>();
  const [answers, choose] = useState<Record<number, number>>({});
  const [grade, setGrade] = useState<Grade>();
  return <>
    <View style={studyStyles.header}>
      <BookCover doc={doc} />
      <View style={styles.flex}>
        <Text style={studyStyles.pdfLabel}>PDF miễn phí · Toàn quốc</Text>
        <Text accessibilityRole="header" style={styles.detailTitle}>{doc.title}</Text>
        <Text style={styles.small}>{doc.subject}{study.data ? ' · ' + study.data.pageCount + ' trang' : ''}</Text>
      </View>
    </View>
    <View style={styles.wrap}>
      <Button caption="Mở / tải PDF" alt onPress={() => void Linking.openURL(pdfUrl(doc, page))} />
      <Button caption="Trạm in nội vùng" onPress={print} />
    </View>
    <View accessibilityRole="tablist" style={studyStyles.tabs}>
      {([
        ['reader', 'Đọc PDF'], ['summary', 'Tóm tắt TL;DR'], ['quiz', 'Quiz 3 câu'], ['ask', 'Hỏi đáp PDF'],
      ] as const).map(([item, label]) => <Pressable key={item} accessibilityRole="tab" accessibilityLabel={label}
        accessibilityState={{ selected: tab === item }} aria-selected={tab === item} onPress={() => setTab(item)}
        style={[studyStyles.tab, tab === item && studyStyles.tabActive]}>
        <Text style={[studyStyles.tabText, tab === item && studyStyles.tabTextActive]}>{label}</Text>
      </Pressable>)}
    </View>
    {tab === 'reader' && <>
      <PdfPreview key={page} page={page} url={pdfUrl(doc, page)} image={endpoint + '/study/' + doc.id + '/pages/' + page} />
      <View style={studyStyles.pageControls}>
        <Button caption="Trang trước" alt disabled={page <= 1} onPress={() => setPage(page - 1)} />
        <Text style={styles.body}>Trang {page} / {study.data?.pageCount || '…'}</Text>
        <Button caption="Trang sau" alt disabled={!study.data || page >= study.data.pageCount} onPress={() => setPage(page + 1)} />
      </View>
    </>}
    {study.loading && <Text>Đang đọc PDF…</Text>}
    {study.error && <View style={styles.panel}><Text style={styles.notice}>{study.error}</Text><Button caption="Thử lại" alt onPress={study.refresh} /></View>}
    {!!study.data && <>
      {tab === 'summary' && <View style={studyStyles.panel}>
        <Text style={styles.heading}>{study.data.mode === 'gemini' ? 'Tóm tắt TL;DR' : 'Trích đoạn PDF'}</Text>
        {study.data.summary.map((line, index) => <Text key={index} style={styles.body}>• {line}</Text>)}
      </View>}
      {tab === 'ask' && <View style={studyStyles.panel}>
        <Text style={styles.heading}>Hỏi đáp theo trang</Text>
        <Field label="Câu hỏi trên PDF" value={question} change={ask} maxLength={1000} />
        <Button caption={action.busy ? 'Đang xử lý…' : 'Hỏi Study Copilot'} disabled={action.busy || !question.trim()}
          onPress={() => void action.run(async () => setAnswer(await api<Answer>('/study/' + doc.id + '/ask', 'POST', { question })))} />
        {answer && <><Text style={styles.body}>{answer.answer}</Text>
          {answer.sources.map(source => <View key={source.page} style={styles.panel}>
            <Button caption={'Xem trang ' + source.page} alt onPress={() => {
              setPage(source.page);
              setTab('reader');
            }} />
            <Text style={styles.small}>{source.excerpt}</Text>
          </View>)}</>}
      </View>}
      {tab === 'quiz' && <View style={studyStyles.panel}>
        <Text style={styles.heading}>Quiz ôn thi · 3 câu</Text>
        {!study.data.quiz.length && <Text style={styles.body}>Quiz sẽ có khi Gemini được cấu hình và xử lý PDF này.</Text>}
        {study.data.quiz.map((item, index) => <View key={index} style={styles.panel}>
          <Text style={styles.bold}>{index + 1}. {item.question}</Text>
          {item.options.map((option, optionIndex) => <Button key={optionIndex} caption={option} alt={answers[index] !== optionIndex}
            disabled={!!grade || action.busy} onPress={() => choose(values => ({ ...values, [index]: optionIndex }))} />)}
          {grade && <><Text style={styles.body}>{grade.results[index].correct ? 'Đúng' : 'Đáp án: ' + item.options[grade.results[index].answer]} · {grade.results[index].explanation}</Text>
            <Button caption={'Xem trang ' + grade.results[index].page} alt onPress={() => {
              const citation = grade.results[index].page;
              setPage(citation);
              setTab('reader');
            }} /></>}
        </View>)}
        {!!study.data.quiz.length && !grade && <Button caption="Nộp quiz" disabled={action.busy || Object.keys(answers).length !== 3}
          onPress={() => void action.run(async () => setGrade(await api<Grade>('/study/' + doc.id + '/quiz', 'POST', { answers: [answers[0], answers[1], answers[2]] })))} />}
        {grade && <Text style={styles.bold}>Đúng {grade.score}/3 · {grade.awarded ? '+5 EduPoints' : 'Điểm đã nhận trước đó'}</Text>}
      </View>}
    </>}
    {!!action.error && <Text accessibilityRole="alert" style={styles.notice}>{action.error}</Text>}
  </>;
}


export function PrintCatalog({ api, onSelect }: { api: Api; onSelect: (item: Listing) => void }) {
  const listings = useFeature<Listing[]>(api, '/documents?scope=national&type=digital');
  const eligible = listings.data?.filter(item => item.studyAvailable);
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
  tabs: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: '#E0F2FE', borderWidth: 1, borderColor: '#BAE6FD', borderRadius: 12 },
  tab: { flex: 1, minWidth: 0, minHeight: 41, paddingHorizontal: 3, justifyContent: 'center', borderRadius: 9 },
  tabActive: { backgroundColor: '#0D7490' },
  tabText: { color: '#0C4A6E', fontSize: 11, textAlign: 'center', fontWeight: '800' },
  tabTextActive: { color: '#fff' },
  panel: { gap: 10, borderRadius: 15, padding: 14, borderColor: '#BAE6FD', borderWidth: 1, backgroundColor: '#F0F9FF' },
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
