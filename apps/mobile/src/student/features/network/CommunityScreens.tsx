// Hiển thị bài viết cộng đồng, bình luận và các nút thả cảm xúc.
import { palette } from '../../palette';
import { HandoffQr } from './DealQr';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { listingLabels, type Listing, type PublicUser } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { BookCover, Button, Field, Segments } from '../../ui';
import { styles } from '../../styles';
import { money } from '../../models';
import { useAction, useFeature } from './useFeature';

const topics = { homework: '#HỏiBàiTập', books: '#TìmSáchGấp', pdf: '#ChiaSẻPDF', courses: '#HỏiMônHọc' };
// Preserve the meaning of earlier votes, especially thanks.
const reactionEmoji = { insightful: '❤️', like: '👍', haha: '😆', angry: '😡', helpful: '💡', thanks: '🙏' };
const topicKeys = Object.keys(topics) as Topic[];
const reactionKeys: Reaction[] = ['insightful', 'like', 'haha', 'angry'];
const reactions = { like: 'Thích', helpful: 'Hữu ích', thanks: 'Cảm ơn', insightful: 'Tim', haha: 'HaHa', angry: 'Phẫn nộ' };
type Topic = keyof typeof topics;
type Reaction = keyof typeof reactions;
type Post = { saved: boolean; id: string; body: string; topic: Topic; author?: PublicUser; mine: boolean; best?: string; createdAt?: string; comments: number;
  reactions: { kind: Reaction; count: number; mine: boolean }[] };
type Attachment = Pick<Listing, 'id' | 'title' | 'type' | 'subject' | 'category' | 'price' | 'hasPdfThumbnail' | 'pdfPageCount' | 'cover'>;
type Comment = { id: string; author?: PublicUser; parent?: string; body: string; createdAt?: string; mine?: boolean; best?: boolean; doc?: Attachment };

function withVote(rows: Post['reactions'], kind: Reaction | null) {
  const votes = rows.map(row => ({ ...row, mine: false, count: row.count - Number(row.mine) }));
  if (kind) {
    const vote = votes.find(item => item.kind === kind);
    if (vote) { vote.mine = true; vote.count++; }
    else votes.push({ kind, count: 1, mine: true });
  }
  return votes.filter(item => item.count > 0);
}

export function CommunityScreen({ wide, api, region, viewer, openDoc, openProfile, inbox, scrollToTop }: {
  api: Api; region: string; viewer: PublicUser; openDoc: (id: string) => void; openProfile: (user: PublicUser) => void; inbox: () => void;
  wide?: boolean; scrollToTop: (offset?: number) => void;
}) {
  const [scope, setScope] = useState<'local' | 'national'>('local');
  const [postScope, setPostScope] = useState(scope);
  const [pendingVotes, setPendingVotes] = useState<Record<string, Reaction | null>>({});
  const [voteErrors, setVoteErrors] = useState<Record<string, string>>({});
  async function reactToPost(id: string, kind: Reaction | null) {
    if (id in pendingVotes) return;
    setReactionPicker('');
    setVoteErrors(prev => ({ ...prev, [id]: '' }));
    setPendingVotes(prev => ({ ...prev, [id]: kind }));
    try {
      await api('/community/' + id + '/reaction', 'PUT', { kind });
      feed.update(rows => rows.map(row => row.id === id ? { ...row, reactions: withVote(row.reactions, kind) } : row));
      feed.refresh();
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Vui lòng thử lại.';
      setVoteErrors(prev => ({ ...prev, [id]: 'Chưa lưu được cảm xúc. ' + reason }));
      setReactionPicker(id);
    } finally {
      setPendingVotes(prev => { const next = { ...prev }; delete next[id]; return next; });
    }
  }
  const [reactionPicker, setReactionPicker] = useState('');
  const [filter, setFilter] = useState<Topic | ''>('');
  const [topic, setTopic] = useState<Topic>('homework');
  const [anonymous, setAnonymous] = useState(false);
  const [draft, setDraft] = useState('');
  const [composing, setComposing] = useState(false);
  const [published, setPublished] = useState(false);
  const [selected, select] = useState('');
  const [view, setView] = useState('all');
  const [postSearch, setPostSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(postSearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [postSearch]);
  const feed = useFeature<Post[]>(api, '/community?scope=' + scope + '&view=' + view + '&q=' + encodeURIComponent(query) + (filter ? '&topic=' + filter : ''));
  const commentPath = selected ? '/community/' + selected + '/comments?limit=50' : '';
  const comments = useFeature<Comment[]>(api, commentPath);
  const [older, setOlder] = useState<Comment[]>([]);
  const [endReached, setEndReached] = useState(false);
  const generation = useRef(0);
  function resetPages() {
    generation.current++;
    setOlder([]);
    setEndReached(false);
  }
  const thread = [...older, ...(comments.data || [])];
  async function loadOlder() {
    const version = generation.current;
    const rows = await api<Comment[]>(commentPath + '&before=' + thread[0].id);
    if (generation.current !== version) return;
    setOlder(current => [...rows, ...current]);
    setEndReached(rows.length < 50);
  }
  const action = useAction();
  const publish = useAction();
  const [parent, setParent] = useState<Comment>();
  const [reply, setReply] = useState('');
  const [attachment, attach] = useState<Listing>();
  const [showAttachments, setShowAttachments] = useState(false);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const suggestions = useFeature<Listing[]>(api, term ? '/documents?q=' + encodeURIComponent(term) : '');
  const commentInput = useRef<ComponentRef<typeof TextInput>>(null);
  function choose(id: string) {
    resetPages();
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
      setView('all'); setPostSearch(''); setQuery(''); setPublished(true);
      scrollToTop();
    });
  }
  const positions = useRef(new Map<string,number>());
  const posts = feed.data || [];
  const popular = wide ? posts.filter(post => post.comments > 0).sort((a,b) => b.comments-a.comments).slice(0,4) : [];
  const timeline = <>
    <View style={feedStyle.header}>
      <View style={feedStyle.row}>
        <View style={styles.flex}>
          <Text accessibilityRole="header" style={[feedStyle.title,wide && {fontSize:26}]}>Cộng đồng</Text>
          <Text style={feedStyle.subtitle}>Hỏi bài, tìm sách và chia sẻ tài liệu</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Hộp thư 1-1" onPress={inbox} style={feedStyle.inbox}>
          <Ionicons name="mail-outline" size={18} color={palette.ink} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Đăng bài" onPress={startPost} style={feedStyle.create}>
          <Ionicons name="add" size={16} color={palette.onAccent} /><Text style={[feedStyle.createText, {color: palette.onAccent}]}>Đăng bài</Text>
        </Pressable>
      </View>
      <View style={feedStyle.row}>
        {(['local','national'] as const).map(key => {
          const selected = key === scope;
          const label = key === 'local' ? region || 'Khu vực' : 'Toàn quốc';
          return <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected}}
            style={[feedStyle.scope, selected && feedStyle.scopeOn]} onPress={() => {setPublished(false); setScope(key); choose('');}}>
            <Ionicons name={key === 'local' ? 'location-outline' : 'globe-outline'} size={19} color={selected ? palette.onAccent : palette.ink} />
            <Text style={[feedStyle.scopeLabel, selected && {color: palette.onAccent}]}>{label}</Text>
          </Pressable>;
        })}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={feedStyle.chips}>
        <TopicChip label="Tất cả" selected={!filter} select={() => { setFilter(''); choose(''); }} />
        {topicKeys.map(key => <TopicChip key={key} label={topics[key]} selected={filter === key}
          select={() => { setFilter(key); choose(''); }} />)}
      </ScrollView>
    </View>
    <View style={[feedStyle.row, feedStyle.search]}>
      <Ionicons name="search-outline" color={palette.ink} size={18} />
      <TextInput style={feedStyle.searchText} accessibilityLabel="Tìm nội dung bài viết" placeholder="Tìm nội dung bài viết" placeholderTextColor={palette.muted}
        maxLength={100} value={postSearch} onChangeText={value => { setPostSearch(value); choose(''); }} />
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Hỏi ngay" onPress={startPost} style={[feedStyle.card, feedStyle.row]}>
      <FeedAvatar user={viewer} mine />
      <Text style={[feedStyle.subtitle, styles.flex]}>Bạn muốn hỏi gì hôm nay?</Text>
      <Text style={feedStyle.ask}>Hỏi ngay</Text>
    </Pressable>
    <View style={feedStyle.tabs}>
      {[{id:'all',label:'Tất cả'}, {id:'mine',label:'Bài của tôi'}, {id:'saved',label:'Đã lưu'}].map(({id,label}) => {
        return <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected: view === id}}
          style={feedStyle.tab} onPress={() => {setView(id); choose('');}}>
          <Text style={[feedStyle.tabLabel, view === id && {fontWeight:'600'}]}>{label}</Text>
          {view === id && <View style={feedStyle.underline} />}
        </Pressable>;
      })}
    </View>
    {published && <Text accessibilityLiveRegion="polite" role="status" style={feedStyle.posted}>
      Đã đăng bài viết trong {scope === 'local' ? 'khu vực ' + region : 'bảng tin Toàn quốc'}.
    </Text>}
    {!!feed.error && <Button alt caption="Tải lại bảng tin" onPress={feed.refresh} />}
    {feed.loading && <Text style={styles.small}>Đang tải bảng tin…</Text>}
    {feed.data?.length === 0 && <View style={styles.emptyState}>
      <Ionicons name="chatbubbles-outline" size={30} color={palette.primary} />
      <Text style={styles.bold}>{query || filter ? 'Không tìm thấy bài viết' : view === 'saved' ? 'Bạn chưa lưu bài viết nào' :
        view === 'mine' ? 'Bạn chưa đăng bài trong mục này' : 'Chưa có bài viết ở đây'}</Text>
      {query || filter || view !== 'all' ?
        <Button caption="Xem tất cả bài viết" alt onPress={() => {
          setFilter(''); setPostSearch(''); setQuery(''); setView('all'); choose('');
        }} /> : scope === 'local' ?
        <Button caption="Xem bài viết toàn quốc" alt onPress={() => { setScope('national'); setPublished(false); choose(''); }} /> :
        <Button caption="Viết bài đầu tiên" onPress={startPost} />}
    </View>}
    {feed.data?.map(post => {
      const pending = post.id in pendingVotes;
      const votes = pending ? withVote(post.reactions, pendingVotes[post.id]) : post.reactions;
      const current = votes.find(item => item.mine);
      const count = votes.reduce((total, item) => total + item.count, 0);
      const expanded = selected === post.id;
      const toggle = () => choose(expanded ? '' : post.id);
      const time = post.createdAt && new Date(post.createdAt).toLocaleDateString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh'});
      const author = post.author;
      const identity = <>
        <FeedAvatar user={author} />
        <View style={styles.flex}>
          <View style={feedStyle.authorLine}>
            <Text numberOfLines={1} style={feedStyle.author}>{author?.name || 'Sinh viên ẩn danh'}</Text>
            {!!time && <Text style={feedStyle.time}>{time}</Text>}
          </View>
          {!!author?.school && <Text numberOfLines={1} style={feedStyle.school}>{author.school}</Text>}
        </View>
      </>;
      return <View key={post.id} style={[feedStyle.card,wide && {padding:18,gap:14}]}
        onLayout={wide ? event => positions.current.set(post.id,event.nativeEvent.layout.y) : undefined}>
        <View style={[feedStyle.row, feedStyle.postTop]}>
          {author ? <Pressable accessibilityRole="button" accessibilityLabel={'Hồ sơ ' + author.name}
            onPress={() => openProfile(author)} style={[feedStyle.row, styles.flex]}>{identity}</Pressable> :
            <View style={[feedStyle.row, styles.flex]}>{identity}</View>}
          <Text style={feedStyle.tag}>{topics[post.topic]}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={post.saved ? 'Bỏ lưu bài viết' : 'Lưu bài viết'}
            hitSlop={8} disabled={action.busy} onPress={() => void action.run(async () => {
              await api('/community/' + post.id + '/save','POST',{ saved: !post.saved });
              if (view === 'saved' && expanded) choose('');
              feed.refresh();
            })}>
            <Ionicons name={post.saved ? 'bookmark' : 'bookmark-outline'} size={20} color={palette.primaryHover} />
          </Pressable>
        </View>
        <Text style={feedStyle.body}>{post.body}</Text>
        <View style={feedStyle.summary}>
          <View style={feedStyle.fact}><Ionicons name="thumbs-up-outline" size={15} color={palette.muted} />
            <Text style={feedStyle.meta}>{count} {votes.some(item => item.kind !== 'like') ? 'cảm xúc' : 'lượt thích'}</Text>
          </View>
          <Pressable accessibilityRole="button" style={feedStyle.fact} onPress={toggle}>
            <Ionicons name="chatbubble-outline" size={15} color={palette.muted} />
            <Text style={feedStyle.meta}>{post.comments} bình luận</Text>
          </Pressable>
        </View>
        {!!voteErrors[post.id] && <Text accessibilityRole="alert" style={{ color: '#B42318' }}>{voteErrors[post.id]}</Text>}
        {reactionPicker === post.id && <View style={feedStyle.reactions}>
          {reactionKeys.map(kind => <Pressable key={kind} accessibilityRole="button" accessibilityLabel={reactions[kind]} accessibilityState={{ selected: current?.kind === kind }}
            disabled={pending} style={({ pressed }) => [feedStyle.reaction, (pressed || current?.kind === kind) && feedStyle.actionActive]}
            onPress={() => void reactToPost(post.id, current?.kind === kind ? null : kind)}>
            <Text style={{ fontSize: 28, lineHeight: 36 }}>{reactionEmoji[kind]}</Text>
            <Text style={{ fontSize: 12, fontWeight: '500', color: palette.ink }}>{reactions[kind]}</Text>
          </Pressable>)}
        </View>}
        <View style={feedStyle.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel={current ? reactions[current.kind] : 'Thích'}
            disabled={pending} accessibilityState={{ busy: pending, expanded: reactionPicker === post.id }} aria-expanded={reactionPicker === post.id}
            onPress={() => setReactionPicker(reactionPicker === post.id ? '' : post.id)}
            style={[feedStyle.action, !!current && feedStyle.actionActive]}>
            {current ? <Text>{reactionEmoji[current.kind]}</Text> : <Ionicons name="thumbs-up-outline" size={17} color={palette.muted} />}
            <Text style={feedStyle.actionText}>{current ? reactions[current.kind] : 'Thích'}</Text>
          </Pressable>
          <View style={feedStyle.divider} />
          <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Đóng bình luận' : 'Bình luận'}
            accessibilityState={{ expanded }} aria-expanded={expanded} onPress={toggle}
            style={[feedStyle.action, expanded && feedStyle.actionActive]}>
            <Ionicons name="chatbox-outline" size={16} color={palette.muted} />
            <Text style={feedStyle.actionText}>{expanded ? 'Đóng bình luận' : 'Bình luận'}</Text>
          </Pressable>
        </View>
        {expanded && <View style={feedStyle.thread}>
          {comments.loading && <Text style={feedStyle.meta}>Đang tải bình luận…</Text>}
          {comments.data?.length === 0 && <Text style={feedStyle.meta}>Chưa có bình luận.</Text>}
          {!endReached && comments.data?.length === 50 && <Button caption="Xem thêm bình luận" alt
            disabled={action.busy} onPress={() => void action.run(loadOlder)} />}
          {!!thread.length && <CommentThread rows={thread} onProfile={openProfile} onDoc={openDoc}
            canPin={post.mine && !post.best} busy={action.busy}
            onReply={item => { setParent(item); commentInput.current?.focus(); }}
            onPin={item => void action.run(async () => {
              await api('/community/' + post.id + '/best', 'POST', { comment: item.id });
              feed.refresh(); resetPages(); comments.refresh();
            })} />}
          {parent && <View style={feedStyle.replyContext}>
            <Text style={[feedStyle.meta, styles.flex]} numberOfLines={1}>Đang trả lời {parent.author?.name || 'sinh viên ẩn danh'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Bỏ chọn trả lời" onPress={() => setParent(undefined)} style={feedStyle.clearContext}>
              <Ionicons name="close" size={17} color={palette.primary} />
            </Pressable>
          </View>}
          {attachment && <View style={feedStyle.replyContext}>
            <Ionicons name="document-text-outline" size={16} color={palette.primary} />
            <Text documentTitle style={[feedStyle.meta, styles.flex]} numberOfLines={1}>{attachment.title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Bỏ học liệu đính kèm" onPress={() => attach(undefined)} style={feedStyle.clearContext}>
              <Ionicons name="close" size={17} color={palette.primary} />
            </Pressable>
          </View>}
          <View style={feedStyle.commentComposer}>
            <View style={feedStyle.commentEntry}>
              <TextInput ref={commentInput} accessibilityLabel="Nội dung bình luận"
                placeholder={parent ? 'Viết câu trả lời…' : 'Viết bình luận…'} placeholderTextColor={palette.muted}
                style={feedStyle.commentInput} value={reply} onChangeText={setReply} maxLength={1200} multiline />
              <Pressable accessibilityRole="button" accessibilityLabel="Đính kèm học liệu" accessibilityState={{ expanded: showAttachments }} aria-expanded={showAttachments}
                onPress={() => setShowAttachments(value => !value)} style={[feedStyle.attachButton, showAttachments && feedStyle.actionActive]}>
                <Ionicons name="attach-outline" size={20} color={palette.primaryHover} />
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Gửi bình luận" disabled={!reply.trim() || action.busy}
              style={[feedStyle.fileButton, feedStyle.send, (!reply.trim() || action.busy) && feedStyle.disabled]}
              onPress={() => void action.run(async () => {
                await api('/community/' + post.id + '/comments', 'POST', { body: reply.trim(), parent: parent?.id, doc: attachment?.id });
                setReply(''); setParent(undefined); attach(undefined); setTerm(''); setSearch(''); setShowAttachments(false);
                feed.refresh(); resetPages(); comments.refresh();
              })}><Ionicons name="send-outline" size={16} color="#fff" /></Pressable>
          </View>
          {showAttachments && <View style={feedStyle.attachmentPicker}>
            <Field appearance="site" label="Tên học liệu muốn đính kèm" value={search} change={setSearch} maxLength={100} />
            <Button caption="Tìm học liệu đính kèm" alt disabled={!search.trim()} onPress={() => setTerm(search.trim())} />
            {suggestions.loading && <Text style={feedStyle.meta}>Đang tìm học liệu…</Text>}
            {suggestions.data?.length === 0 && <Text style={feedStyle.meta}>Không tìm thấy học liệu phù hợp.</Text>}
            {suggestions.data?.slice(0, 5).map(item => <AttachmentCard key={item.id} doc={item} label="Chọn" onPress={() => {
              attach(item); setShowAttachments(false);
            }} />)}
          </View>}
        </View>}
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
                <Ionicons name="close" size={20} color={palette.ink} />
              </Pressable>
            </View>
            <Segments items={[{ id: 'local', label: 'Khu vực ' + region }, { id: 'national', label: 'Công khai Toàn quốc' }]}
              value={postScope} change={setPostScope} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={feedStyle.chips}>
              {topicKeys.map(key => <TopicChip key={key} label={topics[key]} selected={topic === key} select={() => setTopic(key)} />)}
            </ScrollView>
            <TextInput accessibilityLabel="Nội dung bài viết" value={draft} onChangeText={setDraft} multiline maxLength={1800}
              placeholder="Đặt câu hỏi bài tập, kinh nghiệm qua môn hoặc tìm giáo trình..." placeholderTextColor={palette.muted}
              style={feedStyle.textarea} />
            <Pressable accessibilityRole="switch" accessibilityLabel="Chế độ hỏi ẩn danh" accessibilityState={{ checked: anonymous }}
              onPress={() => setAnonymous(!anonymous)} style={feedStyle.anonymous}>
              <Ionicons name="eye-off-outline" size={18} color={palette.muted} />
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
  if (!wide) return timeline;
  return <View style={styles.webSplit}>
    <View style={{flex:1,minWidth:0,gap:14}}>{timeline}</View>
    <View style={{width:'28%',maxWidth:320,gap:16}}>
      <View style={feedStyle.aside}>
        <View style={feedStyle.row}><Ionicons name="trending-up-outline" size={20}/><Text style={styles.bold}>Chủ đề nổi bật</Text></View>
        {topicKeys.map(key => ({key,count:posts.filter(post => post.topic === key).length}))
          .sort((a,b) => b.count-a.count).map(({key,count}) =>
            <Pressable key={key} accessibilityRole="button" accessibilityState={{selected:filter === key}}
              onPress={() => {setFilter(filter === key ? '' : key); choose(''); scrollToTop();}} style={feedStyle.row}>
              <Text style={[styles.flex,{fontWeight:'500'}]}>{topics[key]}</Text>
              <Text style={feedStyle.tag}>{filter && filter !== key ? 'Xem' : count + ' bài'}</Text>
            </Pressable>)}
      </View>
      {!!popular.length && <View style={feedStyle.aside}>
        <View style={feedStyle.row}><Ionicons name="chatbubbles-outline" size={18}/><Text style={styles.bold}>Đang được thảo luận</Text></View>
        {popular.map(post => <Pressable key={post.id} accessibilityRole="button"
          onPress={() => {choose(post.id); scrollToTop(positions.current.get(post.id));}}>
          <Text numberOfLines={2} style={{fontWeight:'500',lineHeight:20}}>{post.body}</Text>
          <Text style={feedStyle.subtitle}>{post.comments} bình luận</Text>
        </Pressable>)}
      </View>}
    </View>
  </View>;
}

function CommentThread({ rows, onProfile, onDoc, canPin, busy, onReply, onPin }: {
  rows: Comment[]; onProfile: (user: PublicUser) => void; onDoc: (id: string) => void;
  canPin: boolean; busy: boolean; onReply: (item: Comment) => void; onPin: (item: Comment) => void;
}) {
  const byParent = new Map<string, Comment[]>();
  const visibleIds = new Set(rows.map(row => row.id));
  for (const row of rows) {
    const key = row.parent && visibleIds.has(row.parent) ? row.parent : '';
    const siblings = byParent.get(key) ?? [];
    siblings.push(row);
    byParent.set(key, siblings);
  }

  function branch(parent: string, depth: number) {
    return byParent.get(parent)?.map(item => {
      const author = item.author;
      const time = postTime(item.createdAt);
      const children = byParent.has(item.id);
      const identity = <>
        <FeedAvatar user={author} compact />
        <View style={feedStyle.authorLine}>
          <Text numberOfLines={1} style={feedStyle.commentAuthor}>{author?.name || 'Sinh viên ẩn danh'}</Text>
          {!!time && <Text style={feedStyle.time}>{time}</Text>}
        </View>
      </>;
      return <View key={item.id} style={feedStyle.commentBranch}>
        {depth > 0 && depth <= 2 && <View pointerEvents="none" style={feedStyle.branchElbow} />}
        <View style={[feedStyle.commentBubble, item.best && feedStyle.bestComment]}>
          {author ? <Pressable accessibilityRole="button" accessibilityLabel={'Hồ sơ ' + author.name}
            onPress={() => onProfile(author)} style={feedStyle.row}>{identity}</Pressable> :
            <View style={feedStyle.row}>{identity}</View>}
          <Text style={feedStyle.commentBody}>{item.body}</Text>
          {item.best && <Text style={feedStyle.bestLabel}>Câu trả lời hay nhất</Text>}
        </View>
        {item.doc && <AttachmentCard doc={item.doc} onPress={() => onDoc(item.doc!.id)} />}
        <View style={feedStyle.commentActions}>
          <Pressable accessibilityRole="button" onPress={() => onReply(item)} style={feedStyle.commentAction}>
            <Text style={feedStyle.commentActionText}>Trả lời</Text>
          </Pressable>
          {canPin && !item.mine && <Pressable accessibilityRole="button" disabled={busy}
            onPress={() => onPin(item)} style={feedStyle.commentAction}>
            <Text style={feedStyle.commentActionText}>Ghim câu trả lời</Text>
          </Pressable>}
        </View>
        {children && <View style={depth < 2 ? feedStyle.branchRail : feedStyle.commentBranch}>
          {branch(item.id, depth + 1)}
        </View>}
      </View>;
    });
  }
  return <View style={feedStyle.commentList}>{branch('', 0)}</View>;
}

function AttachmentCard({ doc, onPress, label = 'Xem' }: { doc: Attachment; onPress: () => void; label?: string }) {
  const amount = doc.type === 'digital' ? 'Miễn phí' :
    doc.type === 'points' && typeof doc.price === 'number' ? doc.price + ' EduPoints' :
      doc.type === 'sale' && typeof doc.price === 'number' ? money(doc.price) : listingLabels[doc.type];
  return <Pressable accessibilityRole="button" accessibilityLabel={label + ' ' + doc.title} onPress={onPress} style={feedStyle.attachmentCard}>
    <BookCover doc={doc} compact />
    <View style={styles.flex}>
      <Text documentTitle style={feedStyle.commentAuthor} numberOfLines={2}>{doc.title}</Text>
      {!!doc.subject && <Text style={feedStyle.time} numberOfLines={1}>{doc.subject}</Text>}
      {!!amount && <Text style={feedStyle.attachmentAmount}>{amount}</Text>}
    </View>
    <View style={feedStyle.attachmentAction}>
      <Text style={feedStyle.commentActionText}>{label}</Text>
      <Ionicons name={label === 'Xem' ? 'eye-outline' : 'add'} color={palette.primaryHover} size={13} />
    </View>
  </Pressable>;
}

function TopicChip({ label, selected, select }: { label: string; selected: boolean; select: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={select}
    style={[feedStyle.chip, selected && feedStyle.chipOn]}>
    <Text style={[feedStyle.chipText, selected && feedStyle.chipTextOn]}>{label}</Text>
  </Pressable>;
}

function FeedAvatar({ user, mine = false, compact = false }: { user?: PublicUser; mine?: boolean; compact?: boolean }) {
  if (!user) return <View style={[feedStyle.avatar, compact && feedStyle.commentAvatar]}>
    <Ionicons name="person-outline" color={palette.ink} size={compact ? 15 : 19} />
  </View>;
  const initials = user.name.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toLocaleUpperCase('vi');
  return user?.avatar ? <Image accessibilityIgnoresInvertColors source={{ uri: user.avatar }} style={[feedStyle.avatar, compact && feedStyle.commentAvatar]} /> :
    <View style={[feedStyle.avatar, compact && feedStyle.commentAvatar, mine && feedStyle.avatarMine]}>
      <Text style={[feedStyle.author, compact && feedStyle.commentInitial, mine && feedStyle.createText]}>{initials || '?'}</Text>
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

type Offer = { _id: string; status: string; members: string[]; accepted: string[]; verified: string[]; qrMode?: boolean; people: PublicUser[];
  books: { doc: string; owner: string; receiver: string; title: string; value: number }[] };
export function PreviousSwapOffers({ api, userId, onCompleted }: { api: Api; userId: string; onCompleted: () => void }) {
  const offers = useFeature<Offer[]>(api, '/barter/offers');
  const action = useAction();
  const [expanded, setExpanded] = useState(false);
  const pending = offers.data?.filter(offer => offer.status === 'proposed' || offer.status === 'agreed');
  if (!pending?.length) return null;
  return <>
    <Button caption={expanded ? 'Thu gọn đề nghị cũ' : 'Đề nghị cũ đang xử lý (' + pending.length + ')'} alt onPress={() => setExpanded(value => !value)} />
    {expanded && pending.map(offer => {
      const status = { proposed: 'Chờ các bên đồng ý', agreed: 'Đã đồng ý · Chờ trao sách', completed: 'Đã hoàn tất', cancelled: 'Đã hủy' }[offer.status];
      const adjustment = offer.books.reduce((sum, book) => sum + (book.owner === userId ? book.value : book.receiver === userId ? -book.value : 0), 0);
      const update = (command: 'accept' | 'cancel') => void action.run(async () => {
        await api('/barter/offers/' + offer._id, 'POST', { action: command }); offers.refresh();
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
              const result = await api<{ status: string }>('/barter/offers/' + offer._id, 'POST', { action: 'scan', code });
              offers.refresh();
              if (result.status === 'completed') onCompleted();
            }} />}
        {['agreed', 'proposed'].includes(offer.status) && <Button caption="Hủy đề nghị" disabled={action.busy} alt onPress={() => update('cancel')} />}
      </View>;
    })}
    {!!(action.error || offers.error) && <Text style={styles.notice}>{action.error || offers.error}</Text>}
  </>;
}


const feedStyle = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 6 },
  posted: { borderRadius: 12, padding: 11, backgroundColor: palette.tint, color: palette.ink, fontSize: 13, fontWeight: '700' },
  aside: {gap:18,padding:18,borderWidth:1,borderRadius:16,borderColor:palette.line},
  header: { gap: 11 },
  scope: { flex:1, minHeight:40, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:6, paddingHorizontal:6,
    borderWidth:1, borderRadius:12, borderColor:palette.line },
  scopeOn: { backgroundColor:palette.accent, borderColor:palette.accent },
  scopeLabel: { flexShrink:1, fontSize:13, textAlign:'center', color:palette.ink, fontWeight:'600' },
  search: { borderRadius:13, paddingHorizontal:12, backgroundColor:palette.search },
  searchText: { flex:1, minHeight:43, fontSize:13, color:palette.ink },
  tabs: { flexDirection:'row', borderBottomWidth:1, borderColor:palette.line },
  tab: { flex:1, alignItems:'center', justifyContent:'center', minHeight:40 },
  tabLabel: { fontSize:13, color:palette.ink },
  underline: { position:'absolute', bottom:0, width:'65%', height:3, backgroundColor:palette.accent, borderRadius:2 },
  fact: { flexDirection:'row', gap:5, alignItems:'center' },
  divider: { width:1, height:18, alignSelf:'center', backgroundColor:palette.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: { fontSize: 20, fontWeight: '700', color: palette.ink },
  subtitle: { fontSize: 12, lineHeight: 17, color: palette.muted, marginTop: 2 },
  inbox: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: palette.line, borderRadius: 20, backgroundColor: palette.canvas },
  create: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 42, paddingHorizontal: 8, borderRadius: 24, backgroundColor: palette.accent },
  createText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  chip: { minHeight: 30, justifyContent: 'center', paddingHorizontal: 9, borderRadius: 16, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.canvas },
  chipOn: { backgroundColor: palette.navy, borderColor: palette.ink },
  chipText: { color: palette.ink, fontSize: 11, fontWeight: '500' },
  chipTextOn: { color: '#fff' },
  card: { padding: 12, gap: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, borderRadius: 18, boxShadow: '0px 1px 2px #10241b0d' },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.tint },
  avatarMine: { backgroundColor: palette.primary },
  ask: { color: palette.primary, backgroundColor: palette.tint, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, fontSize: 12, fontWeight: '700' },
  postTop: { alignItems: 'flex-start' },
  authorLine: { gap: 2 },
  author: { fontSize: 13, color: palette.ink, fontWeight: '600', flexShrink: 1 },
  time: { color: palette.muted, fontSize: 11 },
  school: { color: palette.primary, fontWeight: '600', fontSize: 11, marginTop: 2 },
  tag: { color: palette.ink, backgroundColor: palette.tint, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, fontSize: 11, fontWeight: '700' },
  body: { color: palette.ink, fontSize: 15, lineHeight: 23 },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  meta: { color: palette.muted, fontSize: 12, fontWeight: '500' },
  actions: { flexDirection: 'row', gap: 5, borderTopWidth: 1, borderColor: palette.tint, paddingTop: 5 },
  action: { flex: 1, minHeight: 36, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
  actionActive: { backgroundColor: palette.tint },
  actionText: { color: palette.ink, fontSize: 13, fontWeight: '500' },
  reactions: { flexDirection: 'row', gap: 3, borderRadius: 22, padding: 4, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, maxWidth: 360 },
  reaction: { flex: 1, alignItems: 'center', paddingVertical: 4, borderRadius: 17 },
  thread: { gap: 8 },
  commentList: { gap: 8 },
  commentBranch: { position: 'relative', gap: 4 },
  branchRail: { marginLeft: 13, paddingLeft: 12, gap: 7, borderLeftWidth: 1, borderColor: palette.railHover },
  branchElbow: { position: 'absolute', left: -12, top: 17, width: 10, height: 8, borderBottomWidth: 1,
    borderLeftWidth: 1, borderBottomLeftRadius: 6, borderColor: palette.railHover },
  commentBubble: { gap: 4, borderRadius: 15, backgroundColor: palette.tint, paddingHorizontal: 9, paddingVertical: 7 },
  commentAvatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: palette.line },
  commentInitial: { fontSize: 11 },
  commentAuthor: { color: palette.ink, fontWeight: '800', fontSize: 13, flexShrink: 1 },
  commentBody: { color: palette.ink, fontSize: 13, lineHeight: 19, paddingLeft: 1 },
  commentActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 11, paddingHorizontal: 8 },
  commentAction: { minHeight: 26, justifyContent: 'center' },
  commentActionText: { color: palette.muted, fontSize: 11, fontWeight: '700' },
  bestComment: { borderWidth: 1, borderColor: palette.railHover, backgroundColor: palette.tint },
  bestLabel: { color: palette.primaryHover, fontWeight: '700', fontSize: 11 },
  attachmentCard: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 7,
    borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: palette.railHover, backgroundColor: palette.tint },
  attachmentAmount: { color: palette.primaryHover, fontSize: 11, fontWeight: '800', marginTop: 2 },
  attachmentAction: { alignItems: 'center', justifyContent: 'center', minHeight: 29, flexDirection: 'row', gap: 3,
    paddingHorizontal: 5, backgroundColor: palette.line, borderRadius: 8 },
  attachmentPicker: { gap: 7 },
  replyContext: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 31, paddingLeft: 8,
    borderRadius: 9, backgroundColor: palette.tint },
  clearContext: { padding: 7 },
  commentComposer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 8, borderTopWidth: 1, borderColor: palette.line },
  commentEntry: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-end', borderRadius: 19, borderWidth: 1,
    borderColor: palette.line, backgroundColor: palette.tint },
  commentInput: { flex: 1, minWidth: 0, minHeight: 37, maxHeight: 114, paddingVertical: 8, paddingLeft: 10, paddingRight: 2,
    color: palette.ink, fontSize: 13 },
  attachButton: { width: 35, height: 37, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  fileButton: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' },
  send: { backgroundColor: palette.primary, borderColor: palette.primary },
  disabled: { opacity: 0.5 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#192E4873' },
  sheet: { width: '100%', maxWidth: 560, maxHeight: '94%', alignSelf: 'center', backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  sheetContent: { padding: 18, paddingBottom: 30, gap: 13 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.tint, alignItems: 'center', justifyContent: 'center' },
  textarea: { minHeight: 100, textAlignVertical: 'top', padding: 12, borderRadius: 12, backgroundColor: palette.canvas, borderWidth: 1, borderColor: palette.line, fontSize: 14, color: palette.ink },
  anonymous: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 10, backgroundColor: palette.canvas, borderRadius: 12, borderWidth: 1, borderColor: palette.line },
  switch: { backgroundColor: palette.line, color: palette.muted, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, fontSize: 12, fontWeight: '700' },
  switchOn: { backgroundColor: palette.primary, color: '#fff' },
});
