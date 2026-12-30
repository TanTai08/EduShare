// Hiển thị hội thoại với trợ lý AI và các tài liệu được gợi ý.
import { palette } from '../../palette';
import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { BookCover } from '../../ui';
import { money, type AiTurn } from '../../models';

const prompts = [
  { label: 'Tìm giáo trình', question: 'Tìm sách giấy và giáo trình' },
  { label: 'PDF miễn phí', question: 'Tìm tài liệu PDF miễn phí' },
  { label: 'Cách đổi EduPoints', question: 'Dùng EduPoints đổi sách như thế nào?' },
];

export function StudyAssistant({ conversations, active, selectThread, question, change, turns, busy, pending, notice, balance, submit, onSource, onBack, onWallet }: {
  conversations?: AiTurn[][]; active: number; selectThread: (index:number) => void;
  question: string; change: (question: string) => void; turns: AiTurn[];
  busy: boolean; pending: string; notice: string; balance: number | undefined;
  submit: (question: string) => void; onSource: (id: string) => void; onBack: () => void; onWallet: () => void;
}) {
  const transcript = useRef<ScrollViewInstance>(null);
  const [composerFocused, setComposerFocused] = useState(false);
  const canSend = !busy && !!question.trim();

  const [search,setSearch] = useState('');
  const blank = conversations?.findIndex(thread => !thread.length) ?? -1;
  return <>
    {conversations && <ScrollView style={s.sidebar} contentContainerStyle={{gap:10,padding:14}}>
      <Pressable accessibilityRole="button" accessibilityLabel="Cuộc trò chuyện mới" disabled={busy}
        onPress={() => selectThread(blank < 0 ? conversations.length : blank)}
        style={[s.entry,{backgroundColor:palette.launch,justifyContent:'center'}]}>
        <Ionicons name="add" size={18}/><Text style={{fontWeight:'600'}}>Cuộc trò chuyện mới</Text>
      </Pressable>
      <TextInput accessibilityLabel="Tìm cuộc trò chuyện" placeholder="Tìm cuộc trò chuyện…"
        style={{backgroundColor:palette.tint,padding:12,borderRadius:10}} value={search} onChangeText={setSearch}/>
      <Text style={s.subtitle}>Trong phiên này</Text>
      {conversations.map((thread,index) => {
        const title = thread[0]?.question;
        if (!title || !title.toLowerCase().includes(search.trim().toLowerCase())) return null;
        return <Pressable key={index} disabled={busy} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{selected:active === index}}
          style={[s.entry,active === index && {backgroundColor:palette.tint}]} onPress={() => selectThread(index)}>
          <Ionicons name="chatbubble-outline" size={16}/><Text numberOfLines={2} style={{flex:1,fontSize:13}}>{title}</Text>
        </Pressable>;
      })}
    </ScrollView>}
    <KeyboardAvoidingView style={[s.screen, conversations && {minWidth:0,backgroundColor:'#fff'}]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.header}>
      <View style={s.headerRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" style={s.headerButton} onPress={onBack}>
          <Ionicons name="arrow-back" size={20} color={palette.primaryHover} />
        </Pressable>
        <Text accessibilityRole="header" style={s.title}>Trợ lý EduShare AI</Text>
        <Ionicons name="sparkles" size={18} color={palette.primary} />
        {!!turns.length && <Pressable accessibilityRole="button" accessibilityLabel="Về đầu cuộc trò chuyện"
          style={s.history} onPress={() => transcript.current?.scrollTo({ y: 0, animated: true })}>
          <Ionicons name="time-outline" size={21} color={palette.primaryHover} />
        </Pressable>}
      </View>
      <View style={s.subline}>
        <Text style={s.subtitle}>Tìm tài liệu và hỏi về EduShare</Text>
        {balance !== undefined && <Pressable accessibilityRole="button" accessibilityLabel={'Ví điểm, ' + balance + ' EduPoints'}
          onPress={onWallet} style={s.balance}>
          <Ionicons name="sparkles-outline" size={12} color={palette.primaryHover} />
          <Text style={s.balanceText}>{balance.toLocaleString('vi-VN')} EduPoints</Text>
        </Pressable>}
      </View>
    </View>

    <ScrollView ref={transcript} style={s.transcript} contentContainerStyle={[s.messages,conversations && {maxWidth:980,padding:20}]} keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => { if (turns.length || pending) transcript.current?.scrollToEnd({ animated: true }); }}>
      {!turns.length && !pending && <View style={s.promptCard}>
        <View style={s.promptHeading}>
          <View style={s.avatar}><Ionicons name="sparkles" size={17} color={palette.primaryHover} /></View>
          <Text style={s.promptTitle}>Bạn cần hỗ trợ gì?</Text>
        </View>
        <View style={s.prompts}>
          {prompts.map(prompt => <Pressable key={prompt.label} accessibilityLabel={prompt.label} accessibilityRole="button" disabled={busy}
            onPress={() => submit(prompt.question)} style={s.prompt}>
            <Ionicons name="chatbubble-outline" size={16} color={palette.primaryHover} />
            <Text style={s.promptText}>{prompt.question}</Text>
            <Ionicons name="arrow-forward" size={16} color={palette.primaryHover} />
          </Pressable>)}
        </View>
      </View>}

      {turns.map((turn, index) => <View key={index} style={s.turn}>
        <View style={s.userBubble}><Text selectable style={s.userText}>{turn.question}</Text></View>
        <View style={s.replyRow}>
          <View style={s.avatar}><Ionicons name="sparkles" size={15} color={palette.primaryHover} /></View>
          <View style={s.reply}>
            <Text selectable style={s.replyText}>{turn.answer}</Text>
            {turn.sources.map(source => {
              const digital = !source.type || source.type === 'digital';
              const cost = digital ? 'Miễn phí' : source.price === undefined ? '' :
                source.type === 'points' ? source.price + ' EduPoints' : money(source.price);
              const metadata = [cost, digital ? source.pdfPageCount && source.pdfPageCount + ' trang' : source.school || source.region]
                .filter(Boolean).join(' · ');
              return <Pressable key={source.id} accessibilityRole="button" accessibilityLabel={'Mở tài liệu ' + source.title}
                onPress={() => onSource(source.id)} style={s.source}>
                <BookCover doc={{ ...source, type: source.type ?? 'digital' }} compact />
                <View style={s.sourceText}>
                  <Text style={[s.sourceTag, digital && s.digitalTag]}>{digital ? 'PDF' : 'Sách giấy'}</Text>
                  <Text numberOfLines={2} style={s.sourceTitle}>{source.title}</Text>
                  {!!metadata && <Text numberOfLines={2} style={s.sourceMeta}>{metadata}</Text>}
                </View>
                <Ionicons name="chevron-forward" size={16} color={palette.muted} />
              </Pressable>;
            })}
          </View>
        </View>
      </View>)}
      {!!pending && <View style={s.turn}>
        <View style={s.userBubble}><Text style={s.userText}>{pending}</Text></View>
        <View style={s.replyRow}>
          <View style={s.avatar}><Ionicons name="sparkles" size={15} color={palette.primaryHover} /></View>
          <View style={[s.reply, s.waiting]}><ActivityIndicator color={palette.primaryHover} />
            <Text accessibilityLiveRegion="polite" style={s.replyText}>Đang trả lời…</Text>
          </View>
        </View>
      </View>}
      {!!notice && <Text accessibilityRole="alert" style={s.notice}>{notice}</Text>}
    </ScrollView>

    <View style={s.composerBar}>
      <View style={[s.composer,conversations && {maxWidth:980}, composerFocused && s.composerFocused]}>
        <TextInput accessibilityLabel="Câu hỏi cho trợ lý AI" multiline maxLength={1000}
          placeholder="Hỏi về sách, tài liệu, EduPoints…" placeholderTextColor={palette.muted} style={s.input}
          value={question} onChangeText={change} editable={!busy} onFocus={() => setComposerFocused(true)}
          onBlur={() => setComposerFocused(false)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Gửi câu hỏi" disabled={!canSend}
          onPress={() => submit(question)} style={[s.send, !canSend && s.sendDisabled]}>
          <Ionicons name="send-outline" size={18} color={palette.onAccent} />
        </Pressable>
      </View>
    </View>
  </KeyboardAvoidingView></>;
}

const s = StyleSheet.create({
  sidebar:{width:'27%',minWidth:230,maxWidth:308,flexGrow:0,borderRightWidth:1,borderColor:palette.line},
  entry:{flexDirection:'row',alignItems:'center',gap:8,padding:12,borderRadius:10},
  screen: { flex: 1, minHeight: 0, backgroundColor: palette.search },
  header: { backgroundColor: '#fff', borderBottomWidth: 1, borderColor: palette.line, paddingHorizontal: 15, paddingVertical: 11, gap: 3 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headerButton: { width: 32, height: 38, alignItems: 'center', justifyContent: 'center', marginLeft: -5 },
  title: { flexShrink: 1, fontSize: 20, fontWeight: '700', color: palette.primaryHover },
  history: { marginLeft: 'auto', width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  subline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subtitle: { flex: 1, color: palette.muted, fontSize: 12 },
  balance: { flexDirection: 'row', gap: 4, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12, backgroundColor: palette.cream },
  balanceText: { color: palette.primaryHover, fontSize: 11, fontWeight: '700' },
  transcript: { flex: 1, minHeight: 0 },
  messages: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: 14, padding: 14 },
  promptCard: { gap: 9, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, padding: 11, borderRadius: 15 },
  promptHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  promptTitle: { flex: 1, color: palette.ink, fontSize: 18, fontWeight: '700' },
  avatar: { width: 30, height: 30, borderRadius: 10, backgroundColor: palette.cream, alignItems: 'center', justifyContent: 'center' },
  prompts: { gap: 8 },
  prompt: { flexDirection:'row', alignItems:'center', gap:10, padding:12, minHeight:48, borderRadius:12, backgroundColor:palette.cream },
  promptText: { flex:1, color: palette.primaryHover, fontSize: 14, fontWeight: '600' },
  turn: { gap: 12 },
  userBubble: { alignSelf: 'flex-end', maxWidth: '87%', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 15, backgroundColor: palette.primaryHover },
  userText: { color: '#fff', fontSize: 14, lineHeight: 21 },
  replyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, paddingRight: 13 },
  reply: { flexShrink: 1, minWidth: 0, gap: 9, borderWidth: 1, borderColor: palette.line, borderRadius: 15, backgroundColor: '#fff', padding: 11 },
  replyText: { color: palette.ink, fontSize: 14, lineHeight: 21, flexShrink: 1 },
  waiting: { flexDirection: 'row', alignItems: 'center' },
  source: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.search },
  sourceText: { flex: 1, minWidth: 0, gap: 3 },
  sourceTag: { alignSelf: 'flex-start', fontSize: 10, fontWeight: '700', color: palette.primaryHover, backgroundColor: palette.cream, paddingHorizontal: 6, borderRadius: 6 },
  digitalTag: { color: palette.ink, backgroundColor: palette.cream },
  sourceTitle: { color: palette.ink, fontSize: 13, fontWeight: '600' },
  sourceMeta: { color: palette.muted, fontSize: 11 },
  notice: { color: '#8A381B', fontSize: 13, padding: 10, backgroundColor: '#FFF0E7', borderRadius: 9 },
  composerBar: { backgroundColor: '#fff', borderTopWidth: 1, borderColor: palette.line, paddingHorizontal: 13, paddingVertical: 9 },
  composer: { width: '100%', maxWidth: 720, alignSelf: 'center', flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    minHeight: 46, borderWidth: 1, borderColor: palette.line, borderRadius: 12, backgroundColor: '#fff', paddingHorizontal: 8, paddingVertical: 4 },
  composerFocused: { borderColor: palette.primary },
  input: { flex: 1, minWidth: 0, maxHeight: 100, paddingVertical: 8, color: palette.ink, fontSize: 14 },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.reader, justifyContent: 'center', alignItems: 'center' },
  sendDisabled: { backgroundColor: palette.muted },
});
