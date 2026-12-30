// Hiển thị trình đọc PDF và bản tóm tắt AI có dẫn số trang.
import { palette } from '../../palette';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { AppState, ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { Listing, PublicUser } from '../../../../../../packages/contracts';
import { endpoint, type Api } from '../../../services/api';
import { BookCover, Button } from '../../ui';
import { styles } from '../../styles';
import { useFeature } from './useFeature';
import { DocumentViewer } from './DocumentViewer';

type StudySummary = { summary: string[]; mode: string; pageCount: number };

export function StudyScreen({ readerId, api, doc, signedIn, onSignIn, onProfile, fullReader, onFullReader }: {
  readerId?: string; api: Api; doc: Listing; signedIn: boolean; onSignIn: () => void; onProfile: (owner: PublicUser) => void;
  fullReader: boolean; onFullReader: (open: boolean) => void;
}) {
  const [tab, setTab] = useState<'reader' | 'summary'>('reader');
  const supported = !!doc.studyAvailable && doc.status === 'approved';
  useEffect(() => {
    if (!signedIn || !supported || (tab !== 'reader' && !fullReader)) return;
    let timer: ReturnType<typeof setTimeout>;
    function track(active: boolean) {
      clearTimeout(timer);
      if (active) timer = setTimeout(() => {
        void api('/recommendations/events', 'POST', { doc: doc.id, kind: 'read' }).catch(() => {});
      }, 30000);
    }
    track(AppState.currentState === 'active');
    const listener = AppState.addEventListener('change', state => track(state === 'active'));
    return () => { clearTimeout(timer); listener.remove(); };
  }, [signedIn, supported, tab, fullReader, api, doc.id]);
  const studyPath = '/study/' + doc.id;
  const study = useFeature<StudySummary>(api, supported && signedIn && tab === 'summary' ? studyPath : '');
  const pageCount = doc.pdfPageCount || study.data?.pageCount;
  const bookmark = 'edushare:reader:' + readerId + ':' + doc.id;
  const currentPage = useRef(1);
  const [ready, setReady] = useState(!readerId);
  useEffect(() => {
    if (!readerId || !supported) return;
    let active = true;
    // A one-page PDF never emits a page-change event.
    void AsyncStorage.setItem('edushare:last-reader:' + readerId, doc.id).catch(() => {});
    void AsyncStorage.getItem(bookmark).then(value => {
      const n = Number(value);
      if (active && Number.isInteger(n) && n > 0 && n <= 150) currentPage.current = n;
    }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [bookmark, readerId, supported, doc.id]);
  function remember(value: unknown) {
    if (typeof value !== 'string' || !/^edushare:page:[1-9][0-9]{0,2}$/.test(value)) return;
    const n = Number(value.split(':')[2]);
    if (n > 150) return;
    currentPage.current = n;
    if (readerId) void AsyncStorage.setItem(bookmark, String(n)).catch(() => {});
  }
  const viewer = ready ? <Reader path={studyPath} start={currentPage.current} onPage={remember} /> : <ActivityIndicator />;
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
          <Ionicons name="chevron-forward" size={16} color={palette.primaryHover} />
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
          <Ionicons name={icon} size={17} color={tab === item ? '#fff' : palette.primaryHover} />
          <Text style={[studyStyles.tabText, tab === item && studyStyles.tabTextActive]}>{label}</Text>
        </Pressable>)}
      </View>

      {tab === 'reader' ? <View style={studyStyles.reader}>
        {!fullReader && viewer}
      </View> : <ScrollView style={studyStyles.summaryScroll} contentContainerStyle={studyStyles.summary}>
        {!signedIn && <View style={studyStyles.summaryCard}>
          <Text style={styles.body}>Đăng nhập để xem tóm tắt.</Text>
          <Button caption="Đăng nhập" onPress={onSignIn} />
        </View>}
        {study.loading && <View style={studyStyles.summaryCard}>
          <View style={styles.row}><ActivityIndicator color={palette.primary} />
            <Text accessibilityLiveRegion="polite" style={styles.body}>Đang chuẩn bị nội dung tóm tắt…</Text>
          </View>
        </View>}
        {!!study.error && <View style={studyStyles.summaryCard}>
          <Text accessibilityRole="alert" style={styles.notice}>{study.error}</Text>
          <Button caption="Thử lại" alt onPress={study.retry} />
        </View>}
        {study.data && <View style={studyStyles.summaryCard}>
          <Text accessibilityRole="header" style={styles.heading}>{study.data.mode === 'gemini' ? 'Tóm tắt tài liệu' : 'Trích đoạn tài liệu'}</Text>
          {study.data.mode === 'extract' && <>
            <Text style={styles.small}>Chưa tạo được bản tóm tắt AI. Dưới đây là trích đoạn từ tài liệu.</Text>
            <Button caption="Thử tóm tắt lại" alt onPress={study.retry} />
          </>}
          {study.data.summary.map((line, index) => {
            const source = /^Trang ([1-9]\d{0,2}) · /.exec(line);
            const page = Number(source?.[1]);
            const linked = source && page <= 150 && page <= (pageCount ?? 0);
            return <View key={index} style={studyStyles.summaryLine}>
              <Text style={studyStyles.summaryBullet}>{index + 1}.</Text>
              <View style={styles.flex}>
                <Text style={styles.body}>{linked ? line.slice(source[0].length) : line}</Text>
                {linked && <Pressable accessibilityRole="button" disabled={!ready} style={studyStyles.source}
                  onPress={() => { currentPage.current = page; onFullReader(true); }}>
                  <Ionicons name="book-outline" size={16} color={palette.primaryHover} />
                  <Text style={studyStyles.tabText}>Xem trang {page}</Text>
                </Pressable>}
              </View>
            </View>;
          })}
        </View>}
      </ScrollView>}

      {fullReader && <Modal visible animationType="fade" onRequestClose={closeReader}>
        <SafeAreaView style={studyStyles.fullReader}>
          <View style={studyStyles.fullHeader}>
            <Text numberOfLines={1} style={[studyStyles.title, styles.flex]}>{doc.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng trình đọc" style={studyStyles.close} onPress={closeReader}>
              <Ionicons name="close-outline" size={24} color={palette.primaryHover} />
            </Pressable>
          </View>
          {viewer}
        </SafeAreaView>
      </Modal>}
    </>}
  </View>;
}

const studyStyles = StyleSheet.create({
  screen: { flex: 1, minHeight: 0, width: '100%', maxWidth: 600, alignSelf: 'center', gap: 12,
    paddingHorizontal: 12, paddingTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: '#fff', padding: 13,
    borderWidth: 1, borderColor: palette.line, borderRadius: 17 },
  pdfLabel: { alignSelf: 'flex-start', borderRadius: 12, backgroundColor: palette.pdfBadge, paddingVertical: 4,
    paddingHorizontal: 8, color: palette.pdfInk, fontSize: 11, fontWeight: '700', marginBottom: 5 },
  title: { fontSize: 19, lineHeight: 24, fontWeight: '600', color: palette.ink },
  author: { marginTop: 8, borderTopWidth: 1, borderColor: palette.line, paddingTop: 7, paddingBottom: 3,
    flexDirection: 'row', alignItems: 'center', gap: 5 },
  authorLabel: { color: palette.muted, fontSize: 13, lineHeight: 18 },
  owner: { color: palette.ink, fontWeight: '800' },
  excerptCard: { borderRadius: 15, gap: 7, padding: 13, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: palette.tint, borderWidth: 1, borderColor: palette.line, borderRadius: 14 },
  tab: { flex: 1, minWidth: 0, minHeight: 43, flexDirection: 'row', paddingHorizontal: 6,
    justifyContent: 'center', alignItems: 'center', gap: 7, borderRadius: 10 },
  tabActive: { backgroundColor: palette.primaryHover },
  tabText: { color: palette.primaryHover, fontSize: 14, textAlign: 'center', fontWeight: '700', flexShrink: 1 },
  tabTextActive: { color: '#fff' },
  reader: { flex: 1, minHeight: 0, borderTopLeftRadius: 13, borderTopRightRadius: 13, overflow: 'hidden',
    borderWidth: 1, borderBottomWidth: 0, borderColor: palette.line, backgroundColor: palette.tint },
  summaryScroll: { flex: 1, minHeight: 0 },
  summary: { paddingBottom: 12 },
  summaryCard: { gap: 12, borderRadius: 14, padding: 15, borderColor: palette.line, borderWidth: 1, backgroundColor: '#fff' },
  summaryLine: { flexDirection: 'row', gap: 8 },
  source: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  summaryBullet: { color: palette.primaryHover, fontSize: 15, lineHeight: 23 },
  close: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  fullReader: { flex: 1, backgroundColor: palette.search },
  fullHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: '#fff' },
});

// Freeze the initial page until this viewer unmounts (full screen or tab switch).
function Reader({ path, start, onPage }: { path: string; start: number; onPage: (value: unknown) => void }) {
  const [url] = useState(() => endpoint + path + '/view?page=' + start);
  return <DocumentViewer url={url} onPage={onPage} />;
}
