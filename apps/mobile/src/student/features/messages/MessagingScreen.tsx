// Hiển thị hội thoại và gửi tin nhắn giữa sinh viên.
import { palette } from '../../palette';
import { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import type { Listing, PublicUser } from '../../../../../../packages/contracts';
import { BookCover, Button, Field } from '../../ui';
import { styles } from '../../styles';
import { HandoffProgress } from '../deals/HandoffProgress';
import { price, type Conversation, type Deal, type Message } from '../../models';
import {
  chatAttachmentUrl, fetchChatAttachment, openChatAttachment, pickChatAttachment, type ChatDraftAttachment, type ChatPicker,
} from './chatAttachments';

const vietnamDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const calendarDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: 'numeric', month: 'numeric', year: 'numeric' });
const avatarTints = [
  { background: '#EDE6FA', ink: '#60467C' },
  { background: '#F8E0E8', ink: '#884657' },
  { background: palette.line, ink: palette.primaryHover },
];

function conversationTime(value?: string) {
  if (!value) return '';
  const timestamp = new Date(value);
  if (!Number.isFinite(timestamp.getTime())) return '';
  const now = Date.now();
  const minutes = Math.floor(Math.max(0, now - timestamp.getTime()) / 60_000);
  if (minutes === 0) return 'Vừa xong';
  if (minutes < 60) return minutes + ' phút trước';
  if (vietnamDate.format(timestamp) === vietnamDate.format(now)) return Math.floor(minutes / 60) + ' giờ trước';
  if (vietnamDate.format(timestamp) === vietnamDate.format(now - 86_400_000)) return 'Hôm qua';
  return calendarDate.format(timestamp);
}

export function InboxScreen({ desktop, selected, onBrowse, contactQuery, setContactQuery, contacts, startChat, viewerId }: {
  desktop?: boolean; selected?: string; onBrowse: () => void; contactQuery: string; setContactQuery: (value: string) => void;
  contacts: Conversation[]; startChat: (user: PublicUser) => void; viewerId?: string;
}) {
  return <>
    {!desktop && <View style={inbox.hero}>
      <View style={styles.flex}>
        <Text style={inbox.eyebrow}>Giao dịch</Text>
        <Text style={inbox.heroTitle}>Hộp thư giao dịch</Text>
      </View>
      <View style={inbox.symbol}><Ionicons name="chatbox-ellipses-outline" size={21} color="#D9F1AE" /></View>
    </View>}
    {(contacts.length > 0 || !!contactQuery) && (desktop ?
      <View style={{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,borderRadius:10,backgroundColor:palette.search}}>
        <Ionicons name="search-outline" size={17} color={palette.muted} />
        <TextInput accessibilityLabel="Tìm cuộc trò chuyện" placeholder="Tìm cuộc trò chuyện…" value={contactQuery}
          onChangeText={setContactQuery} maxLength={100} style={{flex:1,minWidth:0,height:42,fontSize:13}} />
      </View> : <Field label="Tìm cuộc trò chuyện" placeholder="Tên hoặc tin nhắn gần nhất" value={contactQuery} change={setContactQuery} maxLength={100} />)}
    <View style={inbox.section}>
      <Text accessibilityRole="header" style={inbox.sectionTitle}>Cuộc trò chuyện</Text>
      <Text accessibilityLabel={contacts.length + ' cuộc trò chuyện'} style={inbox.count}>{contacts.length}</Text>
    </View>
    <View style={inbox.list}>
      {contacts.length ? contacts.map(user => {
        const last = user.lastMessage;
        const time = conversationTime(last?.createdAt);
        const tint = avatarTints[(user.id.charCodeAt(user.id.length - 1) || 0) % avatarTints.length];
        return <Pressable key={user.id} accessibilityRole="button" accessibilityLabel={user.name}
          accessibilityState={{selected:user.id === selected}} style={[inbox.card, user.id === selected && {backgroundColor:palette.selected}]} onPress={() => startChat(user)}>
          {user.avatar ? <Image source={{ uri: user.avatar }} style={inbox.avatar} /> :
            <View style={[inbox.avatar, { backgroundColor: tint.background }]}>
              <Text style={[inbox.initial, { color: tint.ink }]}>{user.name.trim().slice(0, 1).toLocaleUpperCase('vi')}</Text>
            </View>}
          <View style={inbox.summary}>
            <Text numberOfLines={1} style={inbox.name}>{user.name}</Text>
            {!!last?.text && <Text numberOfLines={1} style={inbox.message}>{last.from === viewerId ? 'Bạn: ' : ''}{last.text}</Text>}
            {!!time && <Text style={inbox.time}>{time}</Text>}
          </View>
          <Ionicons name="chevron-forward" size={16} color={palette.primaryHover} />
        </Pressable>;
      }) : <View style={styles.emptyState}>
        <Ionicons name="mail-open-outline" size={28} color={palette.primary} />
        <Text style={styles.bold}>{contactQuery.trim() ? 'Không tìm thấy cuộc trò chuyện' : 'Chưa có tin nhắn'}</Text>
        {!contactQuery.trim() && <Text style={[styles.small,{textAlign:'center'}]}>Mở một cuốn sách hoặc tài liệu photo và chọn “Chat” để liên hệ người đăng.</Text>}
        {contactQuery.trim() ? <Button caption="Xóa từ khóa" alt onPress={() => setContactQuery('')} /> :
          !desktop && <Button caption="Khám phá tài liệu" alt onPress={onBrowse} />}
      </View>}
    </View>
  </>;
}

export function ChatScreen({ desktop, peer, listing, onOpen, deal, onDeal, canBook, onBook, onBack, onProfile, messages, viewerId,
  message, setMessage, attachment, setAttachment, token, busy, notice, onSend, state, retry, older }: {
  desktop?: boolean; peer: PublicUser; listing: Listing | null; onOpen: (doc: Listing) => void; deal?: Deal; onDeal: (id: string) => void;
  canBook: boolean; onBook: () => void; onBack: () => void; onProfile: () => void;
  messages: Message[]; viewerId?: string; message: string; setMessage: (value: string) => void;
  attachment?: ChatDraftAttachment; setAttachment: (value: ChatDraftAttachment | undefined) => void; token: string;
  older?: () => void; state: 'loading'|'ready'|'error'; retry:()=>void; busy: boolean; notice: string; onSend: () => void;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const nearBottom = useRef(true);
  const [focused, setFocused] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');
  const [picking, setPicking] = useState(false);
  const mounted = useRef(false);
  const pickingRef = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const canSend = !!(message.trim() || attachment) && !busy && !picking;
  const pickers: { kind: ChatPicker; name: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
    { kind: 'camera', name: 'Chụp ảnh', icon: 'camera-outline' },
    { kind: 'image', name: 'Gửi ảnh', icon: 'image-outline' },
    { kind: 'file', name: 'Gửi tệp', icon: 'attach-outline' },
  ];

  async function chooseAttachment(picker: ChatPicker) {
    if (pickingRef.current || busy) return;
    pickingRef.current = true;
    setPicking(true);
    setAttachmentError('');
    try {
      const selected = await pickChatAttachment(picker);
      if (selected && mounted.current) setAttachment(selected);
    } catch (error) {
      if (mounted.current) setAttachmentError(error instanceof Error ? error.message : 'Không đọc được tệp đính kèm.');
    } finally {
      pickingRef.current = false;
      if (mounted.current) setPicking(false);
    }
  }

  const day = (item?: Message) => item?.createdAt ? new Date(item.createdAt).toLocaleDateString('vi-VN') : '';
  const quick = listing?.type === 'digital' ? ['Bạn có thể chia sẻ thêm về tài liệu này không?'] :
    ['Sách còn không bạn?', 'Tình trạng sách thế nào?', 'Có thể hẹn ở thư viện không?'];

  return <KeyboardAvoidingView style={[chat.frame, !desktop && chat.mobileFrame]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={chat.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.siteBack}>
        <Ionicons name="arrow-back" size={18} color={palette.ink} />
      </Pressable>
      <View style={styles.flex}>
        <Text accessibilityRole="header" style={chat.name} numberOfLines={1}>{peer.name}</Text>
        <Text style={styles.small} numberOfLines={1}>{peer.school}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onProfile} style={chat.profile}><Text style={chat.profileLabel}>Xem uy tín</Text></Pressable>
    </View>
    {(listing || deal) && <View style={chat.pinned}>
      <View style={chat.pinnedRow}>
        {listing && <Pressable accessibilityRole="button" accessibilityLabel={'Mở ' + listing.title}
          style={[styles.row, styles.flex]} onPress={() => onOpen(listing)}>
          <BookCover doc={listing} compact />
          <View style={styles.flex}><Text style={chat.bookTitle} numberOfLines={2}>{listing.title}</Text>
            <Text style={chat.bookPrice}>{price(listing)}</Text></View>
        </Pressable>}
        {deal && <Pressable accessibilityRole="button" accessibilityLabel="Xem giao dịch" style={chat.booking} onPress={() => onDeal(deal._id)}>
          <Ionicons name="calendar-outline" size={14} color="#fff" /><Text style={chat.bookingLabel}>Xem giao dịch</Text>
        </Pressable>}
        {!deal && canBook && <Pressable accessibilityRole="button" accessibilityLabel="Đề xuất lịch nhận" style={chat.booking} onPress={onBook}>
          <Ionicons name="calendar-outline" size={14} color="#fff" /><Text style={chat.bookingLabel}>Đề xuất lịch nhận</Text>
        </Pressable>}
      </View>
      {(deal || listing?.type !== 'digital') && <HandoffProgress deal={deal} />}
      {!!deal?.time && <Text style={styles.small}>{deal.time}{deal.location ? ' · ' + deal.location : ''}</Text>}
    </View>}
    <ScrollView maintainVisibleContentPosition={{ minIndexForVisible: 1 }} ref={scroll} style={chat.thread} contentContainerStyle={chat.messages} keyboardShouldPersistTaps="handled"
      scrollEventThrottle={40} onScroll={({ nativeEvent }) => {
        nearBottom.current = nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height - nativeEvent.contentOffset.y < 80;
      }}
      onContentSizeChange={() => {
        if (nearBottom.current) scroll.current?.scrollToEnd({ animated: false });
      }}>
      {older && <Pressable accessibilityRole="button" disabled={busy} onPress={older}><Text style={chat.empty}>{busy ? 'Đang tải…' : 'Xem tin nhắn cũ hơn'}</Text></Pressable>}
      {messages.map((item,index) => {
        const mine = item.from === viewerId;
        return <View key={item._id}>
          {day(item) !== day(messages[index-1]) && <Text style={[styles.small,{textAlign:'center', marginVertical:8}]}>{day(item)}</Text>}
          <View style={[chat.message, mine && chat.myMessage]}>
          {!!item.attachment && <ChatMessageAttachment item={item} token={token}
            onError={error => { if (mounted.current) setAttachmentError(error); }} />}
          {!!item.text && <Text style={[chat.bubble, mine && chat.myBubble]}>{item.text}</Text>}
          {!!item.createdAt && <Text style={chat.time}>{new Date(item.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</Text>}
          </View>
        </View>;
      })}
      {state === 'loading' && <Text style={chat.empty}>Đang tải tin nhắn…</Text>}
      {state === 'ready' && !messages.length && <Text style={chat.empty}>Bắt đầu cuộc trò chuyện với {peer.name}.</Text>}
    </ScrollView>
    <View style={chat.composer}>
      {state === 'error' && <Pressable accessibilityRole="button" onPress={retry} style={{paddingVertical:10}}>
        <Text accessibilityRole="alert" style={styles.notice}>Chưa đồng bộ được tin nhắn. Nhấn để thử lại.</Text>
      </Pressable>}
      {!!(notice || attachmentError) && <Text accessibilityRole="alert" style={styles.notice}>{notice || attachmentError}</Text>}
      {!!attachment && <View style={chat.draft}>
        {attachment.previewUri ? <Image source={{ uri: attachment.previewUri }} style={chat.draftImage} /> :
          <Ionicons name="document-attach-outline" size={22} color={palette.primaryHover} />}
        <Text numberOfLines={1} style={[styles.bold, styles.flex]}>{attachment.name}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Bỏ tệp đính kèm" disabled={busy || picking}
          style={chat.tool} onPress={() => setAttachment(undefined)}><Ionicons name="close" color={palette.primaryHover} size={18} /></Pressable>
      </View>}
      {!!listing && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={chat.quick}>
        {quick.map(item => <Pressable key={item} accessibilityRole="button" disabled={busy} style={chat.quickChip}
          onPress={() => setMessage(item)}><Text style={chat.quickLabel}>{item}</Text></Pressable>)}
      </ScrollView>}
      <View style={chat.composeRow}>
        {!focused && pickers.map(picker => <Pressable key={picker.kind} accessibilityRole="button" accessibilityLabel={picker.name}
          disabled={busy || picking} style={[chat.tool, (busy || picking) && chat.disabled]} onPress={() => void chooseAttachment(picker.kind)}>
          <Ionicons name={picker.icon} size={19} color={palette.primaryHover} />
        </Pressable>)}
        <TextInput accessibilityLabel="Nhập tin nhắn" placeholder="Nhắn riêng…" placeholderTextColor={palette.muted}
          style={chat.input} value={message} onChangeText={setMessage} multiline maxLength={2000}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Gửi tin nhắn" disabled={!canSend}
          style={[chat.send, !canSend && chat.disabled]} onPress={() => { setAttachmentError(''); onSend(); }}>
          <Ionicons name="send-outline" size={19} color={palette.onAccent} />
        </Pressable>
      </View>
    </View>
  </KeyboardAvoidingView>;
}

function ChatMessageAttachment({ item, token, onError }: { item: Message; token: string; onError: (error: string) => void }) {
  const [preview, setPreview] = useState<string>();
  const [opening, setOpening] = useState(false);
  const attachment = item.attachment!;

  useEffect(() => {
    if (Platform.OS !== 'web' || attachment.kind !== 'image' || !token) return;
    let url: string | undefined;
    const controller = new AbortController();
    void fetchChatAttachment(item._id, token, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setPreview(url);
    }).catch(() => {});
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [item._id, attachment.kind, token]);

  const source = Platform.OS === 'web' ? (preview ? { uri: preview } : undefined) :
    { uri: chatAttachmentUrl(item._id), headers: { Authorization: 'Bearer ' + token }, cache: 'reload' as const };
  const image = attachment.kind === 'image';

  return <Pressable accessibilityRole="button" accessibilityLabel={'Mở ' + attachment.name} disabled={opening}
    style={[chat.messageFile, image && source && chat.messageImageCard]} onPress={() => void (async () => {
      setOpening(true);
      try { await openChatAttachment(item._id, attachment, token); }
      catch (error) { onError(error instanceof Error ? error.message : 'Không mở được tệp đính kèm.'); }
      finally { setOpening(false); }
    })()}>
    {image && source ? <Image source={source} resizeMode="cover" style={chat.messageImage} /> : <>
      <Ionicons name={image ? 'image-outline' : 'document-attach-outline'} size={23} color={palette.primaryHover} />
      <View style={chat.fileCopy}>
        <Text numberOfLines={2} style={styles.bold}>{attachment.name}</Text>
        <Text style={styles.small}>{opening ? 'Đang mở…' : Math.max(1, Math.round(attachment.size / 1000)) + ' KB'}</Text>
      </View>
      <Ionicons name="download-outline" size={16} color={palette.primaryHover} />
    </>}
  </Pressable>;
}

const inbox = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 15, borderRadius: 18, backgroundColor: palette.navy },
  eyebrow: { color: palette.selected, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  heroTitle: { marginTop: 3, color: '#fff', fontSize: 20, fontWeight: '700' },
  symbol: { width: 44, height: 44, borderRadius: 12, backgroundColor: palette.primary, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 15, color: palette.ink, fontWeight: '700' },
  count: { borderRadius: 13, minWidth: 24, paddingHorizontal: 5, paddingVertical: 3, textAlign: 'center',
    color: palette.primaryHover, backgroundColor: palette.line, fontSize: 11, fontWeight: '700' },
  list: { gap: 8 },
  card: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 11, paddingVertical: 9,
    borderWidth: 1, borderColor: palette.line, borderRadius: 15, backgroundColor: '#fff' },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 17, fontWeight: '700' },
  summary: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: palette.ink, fontSize: 14, fontWeight: '700' },
  message: { color: palette.muted, fontSize: 13 },
  time: { color: palette.muted, fontSize: 11 },
});

const chat = StyleSheet.create({
  frame: { flex: 1, minHeight: 0, minWidth: 0, backgroundColor: palette.search },
  mobileFrame: { width: '100%', maxWidth: 690, alignSelf: 'center' },
  header: { backgroundColor: '#fff', padding: 11, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: 1, borderColor: palette.line },
  name: { fontSize: 16, fontWeight: '700', color: palette.ink },
  profile: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 13, backgroundColor: palette.tint },
  profileLabel: { fontSize: 11, fontWeight: '700', color: palette.ink },
  pinned: { paddingHorizontal: 12, paddingVertical: 9, gap: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: palette.line },
  pinnedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bookTitle: { fontSize: 13, fontWeight: '600', lineHeight: 17, color: palette.ink },
  bookPrice: { fontSize: 12, fontWeight: '700', color: palette.primary, marginTop: 2 },
  booking: { minHeight: 31, paddingHorizontal: 7, paddingVertical: 4, flexDirection: 'row', gap: 4, alignItems: 'center',
    maxWidth: '43%', borderRadius: 15, backgroundColor: palette.primary },
  bookingLabel: { color: '#fff', fontSize: 11, fontWeight: '700', flexShrink: 1 },
  thread: { flex: 1, minHeight: 0 },
  messages: { padding: 13, gap: 11 },
  message: { alignSelf: 'flex-start', maxWidth: '84%', gap: 2 },
  myMessage: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: { backgroundColor: '#fff', color: palette.ink, fontSize: 14, lineHeight: 20, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 15, borderBottomLeftRadius: 4 },
  myBubble: { backgroundColor: palette.primary, color: '#fff', borderBottomLeftRadius: 15, borderBottomRightRadius: 4 },
  time: { fontSize: 10, color: palette.muted, paddingHorizontal: 3 },
  empty: { color: palette.muted, padding: 12, fontSize: 13, textAlign: 'center' },
  composer: { paddingHorizontal: 10, paddingVertical: 8, gap: 7, borderTopWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  quick: { gap: 6, alignItems: 'center' },
  quickChip: { borderRadius: 12, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: palette.tint },
  quickLabel: { fontSize: 11, color: palette.ink, fontWeight: '600' },
  input: { flex: 1, minWidth: 0, minHeight: 42, maxHeight: 100, paddingHorizontal: 13, paddingVertical: 9,
    backgroundColor: palette.search, borderWidth: 1, borderColor: palette.line, borderRadius: 22, color: palette.ink, fontSize: 14 },
  composeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 5 },
  tool: { width: 33, height: 36, borderRadius: 10, marginBottom: 3, backgroundColor: palette.selected,
    justifyContent: 'center', alignItems: 'center' },
  draft: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, paddingHorizontal: 9,
    borderRadius: 12, backgroundColor: palette.tint },
  draftImage: { width: 36, height: 36, borderRadius: 7 },
  messageFile: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9, maxWidth: '100%',
    minWidth: 144, borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.tint },
  messageImageCard: { padding: 0, overflow: 'hidden' },
  messageImage: { width: 200, maxWidth: '100%', height: 145 },
  fileCopy: { flexShrink: 1, minWidth: 0, gap: 3 },
  send: { width: 42, height: 42, borderRadius: 22, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
});
