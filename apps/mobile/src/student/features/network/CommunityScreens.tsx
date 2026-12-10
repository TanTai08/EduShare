import { HandoffQr } from './DealQr';
import { barterListingTypes, bookListingCategory } from '../../../../../../packages/contracts';
import { useState } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Listing, PublicUser } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { BookCover, Button, Field, Segments } from '../../ui';
import { styles } from '../../styles';
import { useAction, useFeature } from './useFeature';

const topics = { homework: '#HỏiBàiTập', books: '#TìmSáchGấp', pdf: '#ChiaSẻPDF', courses: '#HỏiMônHọc' };
const reactionEmoji = { like: '👍', helpful: '💡', thanks: '🙏', insightful: '❤️' };
const topicKeys = Object.keys(topics) as Topic[];
const reactionKeys = Object.keys(reactionEmoji) as Reaction[];
const reactions = { like: 'Thích', helpful: 'Hữu ích', thanks: 'Cảm ơn', insightful: 'Tâm đắc' };
type Topic = keyof typeof topics;
type Reaction = keyof typeof reactions;
type Post = { id: string; body: string; topic: Topic; author?: PublicUser; mine: boolean; best?: string; createdAt?: string; comments: number;
  reactions: { kind: Reaction; count: number; mine: boolean }[] };
type Comment = { id: string; author?: PublicUser; parent?: string; body: string; best?: boolean; doc?: { id: string; title: string } };

export function CommunityScreen({ api, region, viewer, openDoc, openProfile, inbox, scrollToTop }: {
  api: Api; region: string; viewer: PublicUser; openDoc: (id: string) => void; openProfile: (user: PublicUser) => void; inbox: () => void;
  scrollToTop: () => void;
}) {
  const [scope, setScope] = useState<'local' | 'national'>('local');
  const [postScope, setPostScope] = useState(scope);
  const [reactionPicker, setReactionPicker] = useState('');
  const [filter, setFilter] = useState<Topic | ''>('');
  const [topic, setTopic] = useState<Topic>('homework');
  const [anonymous, setAnonymous] = useState(false);
  const [draft, setDraft] = useState('');
  const [composing, setComposing] = useState(false);
  const [published, setPublished] = useState(false);
  const [selected, select] = useState('');
  const feed = useFeature<Post[]>(api, '/community?scope=' + scope + (filter ? '&topic=' + filter : ''));
  const comments = useFeature<Comment[]>(api, selected ? '/community/' + selected + '/comments' : '');
  const action = useAction();
  const publish = useAction();
  const [parent, setParent] = useState<Comment>();
  const [reply, setReply] = useState('');
  const [attachment, attach] = useState<Listing>();
  const [showAttachments, setShowAttachments] = useState(false);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const suggestions = useFeature<Listing[]>(api, term ? '/documents?q=' + encodeURIComponent(term) : '');
  const owner = feed.data?.find(post => post.id === selected);
  const commentRows = comments.data ?? [];
  function thread(parentId?: string, depth = 0): { item: Comment; depth: number }[] {
    return commentRows.filter(item => item.parent === parentId || (!parentId && !item.parent))
      .flatMap(item => [{ item, depth }, ...thread(item.id, depth + 1)]);
  }
  function choose(id: string) {
    select(id); setShowAttachments(false); setReply(''); setParent(undefined); attach(undefined); setTerm(''); setSearch('');
  }
  function startPost() {
    setPublished(false);
    setPostScope(scope);
    setComposing(true);
  }
  function closePost() {
    if (!publish.busy) setComposing(false);
  }
  function submitPost() {
    const body = draft.trim();
    if (!body) return;
    Keyboard.dismiss();
    void publish.run(async () => {
      await api('/community', 'POST', { body, scope: postScope, topic, anonymous });
      setDraft('');
      setAnonymous(false);
      setComposing(false);
      setScope(postScope);
      setFilter('');
      choose('');
      feed.refresh();
      setPublished(true);
      scrollToTop();
    });
  }
  return <>
    <View style={feedStyle.header}>
      <View style={feedStyle.row}>
        <View style={styles.flex}>
          <Text accessibilityRole="header" style={feedStyle.title}>Bảng tin Hỏi đáp Học tập</Text>
          <Text style={feedStyle.subtitle}>Đăng bài hỏi bài tập, tìm giáo trình &amp; chia sẻ tài liệu</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Hộp thư 1-1" onPress={inbox} style={feedStyle.inbox}>
          <Ionicons name="mail-outline" size={18} color="#0F3D2E" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Đăng bài" onPress={startPost} style={feedStyle.create}>
          <Ionicons name="add" size={16} color="#fff" /><Text style={feedStyle.createText}>Đăng bài</Text>
        </Pressable>
      </View>
      <Segments items={[{ id: 'local', label: 'Khu vực ' + region, icon: 'location-outline' },
        { id: 'national', label: 'Toàn quốc', icon: 'globe-outline', iconColor: '#E59A24' }]}
        value={scope} change={value => { setPublished(false); setScope(value); choose(''); }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={screen.chips}>
        <TopicChip label="Tất cả chủ đề" selected={!filter} select={() => { setFilter(''); choose(''); }} />
        {topicKeys.map(key => <TopicChip key={key} label={topics[key]} selected={filter === key}
          select={() => { setFilter(key); choose(''); }} />)}
      </ScrollView>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Hỏi ngay" onPress={startPost} style={[feedStyle.card, feedStyle.row]}>
      <FeedAvatar user={viewer} mine />
      <Text style={[feedStyle.subtitle, styles.flex]}>Bạn đang cần hỏi bài tập hay tìm giáo trình gì?...</Text>
      <Text style={feedStyle.ask}>Hỏi ngay</Text>
    </Pressable>
    {published && <Text accessibilityLiveRegion="polite" role="status" style={feedStyle.posted}>
      Đã đăng bài viết trong {scope === 'local' ? 'khu vực ' + region : 'bảng tin Toàn quốc'}.
    </Text>}
    {feed.loading && <Text style={styles.small}>Đang tải bảng tin…</Text>}
    {feed.data?.length === 0 && <Text style={styles.small}>Chưa có bài viết trong mục này.</Text>}
    {feed.data?.map(post => {
      const current = post.reactions.find(item => item.mine);
      const count = post.reactions.reduce((total, item) => total + item.count, 0);
      const expanded = selected === post.id;
      const toggle = () => choose(expanded ? '' : post.id);
      const time = postTime(post.createdAt);
      const author = post.author;
      const identity = <>
        <FeedAvatar user={author} />
        <View style={styles.flex}>
          <View style={feedStyle.authorLine}>
            <Text numberOfLines={1} style={feedStyle.author}>{author?.name || 'Sinh viên ẩn danh'}</Text>
            {!!time && <Text style={feedStyle.time}>· {time}</Text>}
          </View>
          {!!author?.school && <Text numberOfLines={1} style={feedStyle.school}>{author.school}</Text>}
        </View>
      </>;
      return <View key={post.id} style={feedStyle.card}>
        <View style={[feedStyle.row, feedStyle.postTop]}>
          {author ? <Pressable accessibilityRole="button" accessibilityLabel={'Hồ sơ ' + author.name}
            onPress={() => openProfile(author)} style={[feedStyle.row, styles.flex]}>{identity}</Pressable> :
            <View style={[feedStyle.row, styles.flex]}>{identity}</View>}
          <Text style={feedStyle.tag}>{topics[post.topic]}</Text>
        </View>
        <Text style={feedStyle.body}>{post.body}</Text>
        <View style={feedStyle.summary}>
          <Text style={feedStyle.meta}>{post.reactions.map(item => reactionEmoji[item.kind]).join('') || '👍💡❤️'} {count} lượt bày tỏ cảm xúc</Text>
          <Pressable accessibilityRole="button" onPress={toggle}><Text style={feedStyle.meta}>{post.comments} bình luận</Text></Pressable>
        </View>
        {reactionPicker === post.id && <View style={feedStyle.reactions}>
          {reactionKeys.map(kind => <Pressable key={kind} accessibilityRole="button" accessibilityState={{ selected: current?.kind === kind }}
            disabled={action.busy} style={[feedStyle.reaction, current?.kind === kind && feedStyle.actionActive]}
            onPress={() => void action.run(async () => {
              await api('/community/' + post.id + '/reaction', 'PUT', { kind: current?.kind === kind ? null : kind });
              setReactionPicker(''); feed.refresh();
            })}>
            <Text style={feedStyle.actionText}>{reactionEmoji[kind]} {reactions[kind]}</Text>
          </Pressable>)}
        </View>}
        <View style={feedStyle.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel={current ? reactions[current.kind] : 'Thích · Thả cảm xúc'}
            accessibilityState={{ expanded: reactionPicker === post.id }}
            onPress={() => setReactionPicker(reactionPicker === post.id ? '' : post.id)}
            style={[feedStyle.action, !!current && feedStyle.actionActive]}>
            {current ? <Text>{reactionEmoji[current.kind]}</Text> : <Ionicons name="thumbs-up-outline" size={17} color="#3B5246" />}
            <Text style={feedStyle.actionText}>{current ? reactions[current.kind] : 'Thích · Thả cảm xúc'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Đóng bình luận' : 'Bình luận'}
            accessibilityState={{ expanded }} onPress={toggle}
            style={[feedStyle.action, expanded && feedStyle.actionActive]}>
            <Ionicons name="chatbox-outline" size={16} color="#3B5246" />
            <Text style={feedStyle.actionText}>{expanded ? 'Đóng bình luận' : 'Bình luận'}</Text>
          </Pressable>
        </View>
      {selected === post.id && <>
        {comments.loading && <Text>Đang tải bình luận…</Text>}
        {thread().map(({ item, depth }) => <View key={item.id} style={[styles.panel, { marginLeft: Math.min(depth, 3) * 12 }]}>
          <Text style={styles.bold}>{item.author?.name || 'Sinh viên ẩn danh'}{item.best ? ' · Câu trả lời hay nhất' : ''}</Text>
          <Text style={styles.body}>{item.body}</Text>
          {item.doc && <Button caption={item.doc.title} alt onPress={() => openDoc(item.doc!.id)} />}
          <View style={styles.wrap}><Button caption="Trả lời" alt onPress={() => setParent(item)} />
            {owner?.mine && !owner.best && <Button caption="Ghim câu trả lời" alt disabled={action.busy} onPress={() => void action.run(async () => {
              await api('/community/' + post.id + '/best', 'POST', { comment: item.id }); feed.refresh(); comments.refresh();
            })} />}</View>
        </View>)}
        {parent && <Button caption={'Đang trả lời ' + (parent.author?.name || 'sinh viên ẩn danh') + ' · Bỏ chọn'} alt onPress={() => setParent(undefined)} />}
        <View style={feedStyle.commentComposer}>
          <TextInput accessibilityLabel="Nội dung bình luận" placeholder="Viết bình luận…" placeholderTextColor="#597367"
            style={feedStyle.commentInput} value={reply} onChangeText={setReply} maxLength={1200} multiline />
          <Pressable accessibilityRole="button" accessibilityLabel="Đính kèm học liệu" accessibilityState={{ expanded: showAttachments }}
            onPress={() => setShowAttachments(!showAttachments)} style={[feedStyle.fileButton, showAttachments && feedStyle.actionActive]}>
            <Ionicons name="book-outline" size={17} color="#1B7F5A" />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Gửi bình luận" disabled={!reply.trim() || action.busy}
            style={[feedStyle.fileButton, feedStyle.send, (!reply.trim() || action.busy) && feedStyle.disabled]}
            onPress={() => void action.run(async () => {
              await api('/community/' + post.id + '/comments', 'POST', { body: reply.trim(), parent: parent?.id, doc: attachment?.id });
              setReply(''); setParent(undefined); attach(undefined); setTerm(''); setSearch(''); setShowAttachments(false);
              feed.refresh(); comments.refresh();
            })}><Ionicons name="send-outline" size={16} color="#fff" /></Pressable>
        </View>
        {showAttachments && <>
          <Field appearance="site" label="Tên học liệu muốn đính kèm" value={search} change={setSearch} maxLength={100} />
          <Button caption="Tìm học liệu đính kèm" alt disabled={!search.trim()} onPress={() => setTerm(search.trim())} />
          {suggestions.data?.slice(0, 5).map(item => <Button key={item.id} caption={item.title} alt={attachment?.id !== item.id}
            onPress={() => { attach(item); setShowAttachments(false); }} />)}
        </>}
        {attachment && <Button caption={'Đính kèm ' + attachment.title + ' · Bỏ'} alt onPress={() => attach(undefined)} />}
      </>}
    </View>;
    })}
    <Modal visible={composing} animationType="fade" transparent onRequestClose={closePost}>
      <KeyboardAvoidingView style={feedStyle.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable accessibilityElementsHidden importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={closePost} />
        <View style={feedStyle.sheet} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={feedStyle.sheetContent}>
            <View style={feedStyle.row}>
              <Text accessibilityRole="header" style={[feedStyle.title, styles.flex]}>Đăng bài lên Bảng tin Cộng đồng</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Đóng soạn bài" onPress={closePost} style={feedStyle.close}>
                <Ionicons name="close" size={20} color="#0F3D2E" />
              </Pressable>
            </View>
            <Segments items={[{ id: 'local', label: 'Khu vực ' + region }, { id: 'national', label: 'Công khai Toàn quốc' }]}
              value={postScope} change={setPostScope} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={screen.chips}>
              {topicKeys.map(key => <TopicChip key={key} label={topics[key]} selected={topic === key} select={() => setTopic(key)} />)}
            </ScrollView>
            <TextInput accessibilityLabel="Nội dung bài viết" value={draft} onChangeText={setDraft} multiline maxLength={1800}
              placeholder="Đặt câu hỏi bài tập, kinh nghiệm qua môn hoặc tìm giáo trình..." placeholderTextColor="#5C7267"
              style={feedStyle.textarea} />
            <Pressable accessibilityRole="switch" accessibilityLabel="Chế độ hỏi ẩn danh" accessibilityState={{ checked: anonymous }}
              onPress={() => setAnonymous(!anonymous)} style={feedStyle.anonymous}>
              <Ionicons name="eye-off-outline" size={18} color="#5C7267" />
              <Text style={[feedStyle.actionText, styles.flex]}>Chế độ hỏi ẩn danh</Text>
              <Text style={[feedStyle.switch, anonymous && feedStyle.switchOn]}>{anonymous ? 'Đang bật' : 'Tắt'}</Text>
            </Pressable>
            {!!publish.error && <Text accessibilityRole="alert" style={styles.notice}>{publish.error}</Text>}
            <Button caption={publish.busy ? 'Đang đăng bài…' : 'Đăng bài viết'} disabled={publish.busy || !draft.trim()} onPress={submitPost} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
    {!!(action.error || feed.error || comments.error || suggestions.error) &&
      <Text style={styles.notice} accessibilityRole="alert">{action.error || feed.error || comments.error || suggestions.error}</Text>}
  </>;
}

function TopicChip({ label, selected, select }: { label: string; selected: boolean; select: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={select}
    style={[feedStyle.chip, selected && feedStyle.chipOn]}>
    <Text style={[feedStyle.chipText, selected && feedStyle.chipTextOn]}>{label}</Text>
  </Pressable>;
}

function FeedAvatar({ user, mine = false }: { user?: PublicUser; mine?: boolean }) {
  const initials = user?.name.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toLocaleUpperCase('vi');
  return user?.avatar ? <Image accessibilityIgnoresInvertColors source={{ uri: user.avatar }} style={feedStyle.avatar} /> :
    <View style={[feedStyle.avatar, mine && feedStyle.avatarMine]}>
      <Text style={[feedStyle.author, mine && feedStyle.createText]}>{initials || '?'}</Text>
    </View>;
}

function postTime(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return minutes + ' phút trước';
  if (minutes < 1440) return Math.floor(minutes / 60) + ' giờ trước';
  return date.toLocaleDateString('vi-VN');
}

type Match = { score: number; members: PublicUser[]; books: string[]; difference?: number };
type Offer = { _id: string; status: string; members: string[]; accepted: string[]; verified: string[]; qrMode?: boolean; people: PublicUser[];
  books: { doc: string; owner: string; receiver: string; title: string; value: number }[] };
export function BarterScreen({ api, region, chat, userId, initialWant }: { api: Api; region: string; chat: (person: PublicUser) => void; userId: string; initialWant?: string }) {
  const owned = useFeature<Listing[]>(api, '/documents/mine');
  const offers = useFeature<Offer[]>(api, '/barter/offers');
  const matches = useFeature<{ have?: string; want?: string; wants?: string[]; matches: Match[] }>(api, '/barter');
  const action = useAction();
  const [book, setBook] = useState<string>();
  const [wants, setWants] = useState<string[]>();
  const [term, setTerm] = useState(initialWant ?? '');
  const [mode, setMode] = useState<'direct' | 'loop'>('direct');
  const have = book ?? matches.data?.have;
  const current = matches.data?.wants ?? (matches.data?.want ? [matches.data.want] : []);
  const wishlist = wants ?? current;
  const books = owned.data?.filter(item => item.category === bookListingCategory && barterListingTypes.some(type => type === item.type) && item.status === 'approved' && !item.fulfilled);
  const committedBook = books?.find(item => item.id === matches.data?.have);
  const results = matches.data?.matches.filter(match => (match.members.length === 1) === (mode === 'direct'));
  function addWant() {
    const name = term.trim();
    if (!name || wishlist.length >= 8 || wishlist.some(item => item.toLocaleLowerCase('vi') === name.toLocaleLowerCase('vi'))) return;
    setWants([...wishlist, name]); setTerm('');
  }
  return <>
    <View style={screen.head}><Text accessibilityRole="header" style={[styles.heading, styles.flex]}>Ghép đổi sách</Text>
      <Text style={screen.pill}>Nội vùng {region}</Text></View>
    <View style={screen.card}>
      <Text style={screen.fieldHeading}>Sách bạn đang có</Text>
      {owned.loading && <Text>Đang tải sách của bạn…</Text>}
      {!books?.length && !owned.loading && <Text style={styles.small}>Đăng một sách in và chờ duyệt để bắt đầu ghép đổi.</Text>}
      {books?.map(item => <Button key={item.id} caption={item.title} alt={have !== item.id} onPress={() => setBook(item.id)} />)}
      <Text style={screen.fieldHeading}>Sách kỳ tới bạn cần</Text>
      <View style={styles.wrap}>{wishlist.map(item => <Pressable key={item} accessibilityRole="button" accessibilityLabel={'Bỏ ' + item}
        onPress={() => setWants(wishlist.filter(name => name !== item))} style={screen.wish}>
        <Text style={screen.chipText}>{item} ×</Text></Pressable>)}</View>
      <Field label="Sách bạn cần" value={term} change={setTerm} maxLength={130} />
      <View style={styles.wrap}><Button caption="Thêm" alt disabled={!term.trim() || wishlist.length >= 8} onPress={addWant} />
        <Button caption="Lưu và tìm đối tác" disabled={!have || action.busy || (!wishlist.length && !current.length && !term.trim())}
          onPress={() => void action.run(async () => {
            const next = term.trim() && wishlist.length < 8 ? [...wishlist, term.trim()] : wishlist;
            await api('/barter', 'PUT', { have, wants: next });
            setTerm(''); setWants(undefined); matches.refresh();
          })} /></View>
    </View>
    <Segments items={[{ id: 'direct', label: 'Ghép 1-1 (trực tiếp)' }, { id: 'loop', label: 'Ghép vòng tròn 3 chiều' }]} value={mode} change={setMode} />
    {results?.length === 0 && <Text style={styles.small}>Chưa có đối tác phù hợp trong khu vực này.</Text>}
    {results?.map((match, index) => <View key={index} style={screen.card}>
      <View style={screen.head}><Text style={screen.pill}>{match.score}% khớp từ khóa</Text><Text style={styles.small}>Cùng vùng {region}</Text></View>
      {match.members.length === 1 ? <View style={screen.matchArt}>
        {committedBook && <BookCover doc={committedBook} />}<Ionicons name="repeat-outline" size={25} color="#1B7F5A" />
        <BookCover doc={{ type: 'sale', title: match.books[0] }} />
      </View> : <Text style={styles.body}>Bạn → {match.members.map(person => person.name).join(' → ')} → Bạn</Text>}
      <Text style={styles.body}>{match.books.join(' → ')}</Text>
      {match.difference !== undefined && <Text style={styles.small}>{match.difference === 0 ? 'Đổi ngang' :
        (match.difference > 0 ? 'Bạn bù ' : 'Đối tác bù ') + Math.abs(match.difference) + ' EduPoints dự kiến'}</Text>}
      <Button caption="Gửi đề nghị đổi sách" disabled={action.busy} onPress={() => void action.run(async () => {
        await api('/barter/offers', 'POST', { partners: match.members.map(person => person.id) }); offers.refresh();
      })} />
      {match.members.map(person => <Button key={person.id} caption={'Chat với ' + person.name} alt onPress={() => chat(person)} />)}
    </View>)}
    <View style={styles.panel}><Text style={styles.heading}>Đề nghị đã gửi và nhận</Text><Button caption="Cập nhật đề nghị" alt onPress={offers.refresh} /></View>
    {offers.data?.map(offer => {
      const status = { proposed: 'Chờ các bên đồng ý', agreed: 'Đã đồng ý · Chờ trao sách', completed: 'Đã hoàn tất', cancelled: 'Đã hủy' }[offer.status];
      const adjustment = offer.books.reduce((sum, book) => sum + (book.owner === userId ? book.value : book.receiver === userId ? -book.value : 0), 0);
      const update = (command: 'accept' | 'cancel') => void action.run(async () => {
        await api('/barter/offers/' + offer._id, 'POST', { action: command }); offers.refresh(); matches.refresh(); owned.refresh();
      });
      return <View key={offer._id} style={styles.panel}>
        <Text style={styles.bold}>{status} · {offer.people.map(person => person.name).join(' → ')}</Text>
        <Text style={styles.body}>{offer.books.map(book => book.title).join(' → ')}</Text>
        <Text style={styles.small}>{adjustment === 0 ? 'Đổi ngang' : (adjustment > 0 ? 'Bạn nhận ' : 'Bạn bù ') + Math.abs(adjustment) + ' EduPoints'}</Text>
        {offer.status === 'proposed' && !offer.accepted.includes(userId) && <Button caption="Đồng ý đổi sách" disabled={action.busy} onPress={() => update('accept')} />}
        {offer.status === 'agreed' && (!offer.qrMode || !offer.verified.includes(offer.books.find(book => book.owner === userId)?.receiver ?? '')) &&
          <HandoffQr create={() => api('/barter/offers/' + offer._id + '/qr', 'POST')} />}
        {offer.status === 'agreed' && (!offer.qrMode || !offer.verified.includes(userId)) &&
          <HandoffQr scan={async code => {
              await api('/barter/offers/' + offer._id, 'POST', { action: 'scan', code });
              offers.refresh(); matches.refresh(); owned.refresh();
            }} />}
        {['agreed', 'proposed'].includes(offer.status) && <Button caption="Hủy đề nghị" disabled={action.busy} alt onPress={() => update('cancel')} />}
      </View>;
    })}
    {!!(action.error || matches.error || owned.error || offers.error) && <Text style={styles.notice}>{action.error || matches.error || owned.error || offers.error}</Text>}
  </>;
}


const screen = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, borderColor: '#DAE9E1', borderWidth: 1, padding: 12, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  chips: { flexDirection: 'row', gap: 6 },
  wish: { paddingHorizontal: 9, minHeight: 34, justifyContent: 'center', backgroundColor: '#E7F3EC', borderRadius: 18, maxWidth: '100%' },
  chipText: { color: '#0F3D2E', fontSize: 12, fontWeight: '700' },
  pill: { color: '#1B7F5A', backgroundColor: '#E6F4EE', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4,
    fontSize: 11, fontWeight: '800' },
  fieldHeading: { fontSize: 12, textTransform: 'uppercase', fontWeight: '800', color: '#426757' },
  matchArt: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center', padding: 11, backgroundColor: '#F4F8F5',
    borderWidth: 1, borderColor: '#DAE9E1', borderRadius: 14 },
});

const feedStyle = StyleSheet.create({
  posted: { borderRadius: 12, padding: 11, backgroundColor: '#E6F4EE', color: '#0F3D2E', fontSize: 13, fontWeight: '700' },
  header: { gap: 11, paddingBottom: 12, borderBottomWidth: 1, borderColor: '#E2ECE7', backgroundColor: '#fff', marginHorizontal: -16, marginTop: -12, paddingHorizontal: 16, paddingTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: { fontSize: 17, fontWeight: '700', color: '#0F3D2E' },
  subtitle: { fontSize: 13, lineHeight: 19, color: '#526B5F', marginTop: 2 },
  inbox: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D4E4DC', borderRadius: 20, backgroundColor: '#F7FAF8' },
  create: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 42, paddingHorizontal: 8, borderRadius: 24, backgroundColor: '#1B7F5A' },
  createText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  chip: { minHeight: 30, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 16, borderWidth: 1, borderColor: '#DCE8E1', backgroundColor: '#F7FAF8' },
  chipOn: { backgroundColor: '#0F3D2E', borderColor: '#0F3D2E' },
  chipText: { color: '#3B5246', fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  card: { padding: 14, gap: 11, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2ECE7', borderRadius: 18, boxShadow: '0px 1px 2px #10241b0d' },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E6F4EE' },
  avatarMine: { backgroundColor: '#1B7F5A' },
  ask: { color: '#1B7F5A', backgroundColor: '#EDF4F0', paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, fontSize: 12, fontWeight: '700' },
  postTop: { alignItems: 'flex-start' },
  authorLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6 },
  author: { fontSize: 14, color: '#10241B', fontWeight: '700', flexShrink: 1 },
  time: { color: '#597367', fontSize: 11 },
  school: { color: '#1B7F5A', fontWeight: '600', fontSize: 11, marginTop: 2 },
  tag: { color: '#0F3D2E', backgroundColor: '#EDF4F0', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, fontSize: 11, fontWeight: '700' },
  body: { color: '#10241B', fontSize: 15, lineHeight: 23 },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  meta: { color: '#526B5F', fontSize: 12, fontWeight: '500' },
  actions: { flexDirection: 'row', gap: 5, borderTopWidth: 1, borderColor: '#EEF4F0', paddingTop: 5 },
  action: { flex: 1, minHeight: 36, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  actionActive: { backgroundColor: '#E6F4EE' },
  actionText: { color: '#3B5246', fontSize: 12, fontWeight: '700' },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reaction: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 14, borderWidth: 1, borderColor: '#E2ECE7' },
  commentComposer: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 8, borderTopWidth: 1, borderColor: '#EEF4F0' },
  commentInput: { flex: 1, minWidth: 0, minHeight: 38, maxHeight: 114, paddingVertical: 8, paddingHorizontal: 12,
    borderRadius: 18, borderWidth: 1, borderColor: '#DCE8E1', backgroundColor: '#F7FAF8', color: '#10241B', fontSize: 13 },
  fileButton: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: '#DCE8E1', alignItems: 'center', justifyContent: 'center' },
  send: { backgroundColor: '#1B7F5A', borderColor: '#1B7F5A' },
  disabled: { opacity: 0.5 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#10241B73' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '94%', alignSelf: 'center', backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetContent: { padding: 18, paddingBottom: 30, gap: 13 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F1F6F3', alignItems: 'center', justifyContent: 'center' },
  textarea: { minHeight: 100, textAlignVertical: 'top', padding: 12, borderRadius: 12, backgroundColor: '#F7FAF8', borderWidth: 1, borderColor: '#DCE8E1', fontSize: 14, color: '#10241B' },
  anonymous: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 10, backgroundColor: '#F7FAF8', borderRadius: 12, borderWidth: 1, borderColor: '#E2ECE7' },
  switch: { backgroundColor: '#E4EAE6', color: '#3B5246', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, fontSize: 12, fontWeight: '700' },
  switchOn: { backgroundColor: '#1B7F5A', color: '#fff' },
});
