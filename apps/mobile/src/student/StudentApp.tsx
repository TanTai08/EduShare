import { useUnread } from './features/account/Unread';
import { MyPosts, NewPostButton } from './features/account/MyPosts';
import { CollectionRows, type Collection } from './features/catalog/CollectionRows';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect,useRef,useState } from 'react';
import { BackHandler,Image,Linking,Platform,Pressable,ScrollView,useWindowDimensions,View, type ScrollViewInstance, } from 'react-native';
import { Text } from '../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { academicRegions,documentFileTypes,isPublishedListingType,listingCategories,pdfListingCategory,listingCategory,type DiscoveryFilters as DiscoveryOptions,type Listing,type PublishedListingType,type PublicUser } from '../../../../packages/contracts';
import AdminConsole from '../admin/AdminConsole';
import { sample } from '../sample';
import { styles } from './styles';
import { Button,Field,Cover,Nav } from './ui';
import { blank,emptyLibrary,price,searchable,status,type AiTurn,type LibraryData,type Conversation,type Deal,type Message,type ModerationNotice,type Page,type Point,type User } from './models';
import { emptyEducation, type EducationDraft } from './features/academic/EducationFields';
import { WalletHistory } from './features/account/WalletHistory';
import { AccountScreen, EditProfileScreen, ProfileSaveButton, WalletCard } from './features/account/AccountScreen';
import { RegionScreen } from './features/account/RegionScreen';
import { PublicProfileScreen } from './features/account/PublicProfileScreen';
import { AppointmentForm, AppointmentSubmit } from './features/deals/AppointmentForm';
import { Notifications } from './features/account/Notifications';
import { DealProgress, DealProgressActions, DealSummary, DealsScreen, ReviewScreen } from './features/deals/DealsScreen';
import { appointmentTimestamp, formatAppointment, pastAppointmentMessage, type Appointment } from '../../../../packages/contracts/appointment';
import { AuthScreen } from './features/auth/AuthScreen';
import { rememberView } from './features/catalog/viewHistory';
import { DiscoveryHome } from './features/catalog/DiscoveryHome';
import { initialDiscoveryFilters } from './features/catalog/DiscoveryFilters';
import { DocumentAction, DocumentActions, DocumentHeader, DocumentScreen } from './features/documents/DocumentScreen';
import { downloadDocument } from './features/documents/downloadDocument';
import { PublishPreviewButton, PublishScreen } from './features/publish/PublishScreen';
import { validatePublish } from './features/publish/validation';
import { readDocumentFile } from './features/publish/readDocumentFile';
import { usePublishDraft } from './features/publish/usePublishDraft';
import { ChatScreen, InboxScreen } from './features/messages/MessagingScreen';
import type { ChatDraftAttachment } from './features/messages/chatAttachments';
import { StudyAssistant } from './features/assistant/StudyAssistant';
import { StudentLibrary } from './features/catalog/LibraryHome';
import { SimilarDocuments } from './features/catalog/SimilarDocuments';
import { WebFooter } from './WebFooter';
import { Workspace,palette,type Destination } from './Workspace';

import { useAuth } from '../context/AuthContext';
import { DealQr } from './features/network/DealQr';
import { CommunityScreen, PreviousSwapOffers } from './features/network/CommunityScreens';
import { StudyScreen } from './features/network/StudyScreens';
import { useRealtime } from './features/network/useRealtime';
import { endpoint } from '../services/api';

export default function EduShare() {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 900;
  const [page, go] = useState<Page>(() => desktop ? 'home' : 'welcome');
  const history = useRef<{ page: Page; listing?: Listing; person?: PublicUser }[]>([]);
  const scroll = useRef<ScrollViewInstance>(null);
  const pendingSave = useRef<string | undefined>(undefined);
  const afterLogin = useRef<Page>('home');
  const { token, user: me, restoredUser, api, signIn, signOut, updateUser } = useAuth();
  const previousToken = useRef('');
  const currentToken = useRef(token);
  currentToken.current = token;
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const catalog = useRef({ path: '', offset: 0, loading: false, y: 0 });
  const [more, setMore] = useState<'ready'|'loading'|'end'|'error'>('end');
  async function loadMore() {
    const cursor = catalog.current;
    if (!cursor.path || cursor.loading || more === 'end') return;
    cursor.loading = true;
    setMore('loading');
    try {
      const rows = await api<Listing[]>(cursor.path + '&limit=24&offset=' + cursor.offset);
      if (catalog.current !== cursor) return;
      cursor.offset += rows.length;
      setItems(previous => {
        const seen = new Set(previous.map(d => d.id));
        return [...previous, ...rows.filter(d => !seen.has(d.id))];
      });
      setMore(rows.length < 24 ? 'end' : 'ready');
    } catch {
      if (catalog.current === cursor) setMore('error');
    } finally { cursor.loading = false; }
  }
  const [items, setItems] = useState<Listing[]>([]);
  const [newest, setNewest] = useState<Listing[]>([]);
  const [discovery, setDiscovery] = useState<DiscoveryOptions>(initialDiscoveryFilters);
  const [latestOnly, setLatestOnly] = useState(false);
  const [collection, setCollection] = useState<Collection>();
  const latestPage = page === 'collection' && collection?.title === 'Tài liệu mới';
  const catalogPage = page === 'home' || latestPage;
  function openCollection(list: Collection) {
    setCollection(list);
    if (list.title === 'Tài liệu mới') {
      catalog.current.y = 0;
      setCatalogState('loading');
    }
    open('collection');
  }
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [moderationNotices, setModerationNotices] = useState<ModerationNotice[]>([]);
  const libraryDirty = useRef(false);
  const activeChat = useRef('');
  const [dealFilter, setDealFilter] = useState('');
  const [contactQuery, setContactQuery] = useState('');
  const [library, setLibrary] = useState(emptyLibrary);
  const [libraryFilter, setLibraryFilter] = useState('');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [list, setList] = useState<Listing[]>([]);
  const [doc, setDoc] = useState<Listing>(sample[0]);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('Đà Nẵng');
  const [scope, setScope] = useState<'national' | 'local'>('national');
  const [regionQuery, setRegionQuery] = useState('');
  const [featuredType, setFeaturedType] = useState<PublishedListingType | ''>('');
  const [filter, setFilter] = useState<PublishedListingType | ''>('');
  const [category, setCategory] = useState<typeof listingCategories[number] | ''>('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [registrationStep, setRegistrationStep] = useState<1 | 2>(1);
  const [registration, setRegistration] = useState<EducationDraft>(emptyEducation);
  const [education, setEducation] = useState<EducationDraft>(emptyEducation);
  const [type, setType] = useState<PublishedListingType>('digital');
  const [changingLegacyMode, setChangingLegacyMode] = useState(false);
  const publishDraft = usePublishDraft(api, pick);
  const { form, aiFields, formField, scanBusy } = publishDraft;
  const [publishChecked, setPublishChecked] = useState(false);
  const [editing, setEditing] = useState('');
  const [place, setPlace] = useState('');
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [peer, setPeer] = useState<PublicUser>(sample[0].owner);
  const [contacts, setContacts] = useState<Conversation[]>([]);
  const [chatAttachment, setChatAttachment] = useState<ChatDraftAttachment>();
  const [chatState,setChatState] = useState<'loading'|'ready'|'error'>('loading');
  const [chatRetry,retryChat] = useState(0);
  const drafts = useRef(new Map<string, string>());
  const [chatEnd, setChatEnd] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatDocument, setChatDocument] = useState<Listing | null>(null);
  const [profilePerson, setProfilePerson] = useState<PublicUser>();
  const [recentDeals, setDeals] = useState<Deal[]>([]);
  const [olderDeals, setOlderDeals] = useState<Deal[]>([]);
  const [endHistory, setEndHistory] = useState(false);
  const recentIds = new Set(recentDeals.map(row => row._id));
  const deals = [...recentDeals, ...olderDeals.filter(row => !recentIds.has(row._id))];
  const closedDeals = deals.filter(row => row.status === 'completed' || row.status === 'cancelled');
  function loadOlderDeals() {
    const cursor = closedDeals[closedDeals.length - 1]?._id;
    if (!cursor || busy) return;
    void run(async () => {
      const rows = await api<Deal[]>('/deals?before=' + cursor);
      if (currentToken.current !== token) return;
      setOlderDeals(current => [...new Map([...current, ...rows].map(row => [row._id, row])).values()]);
      setEndHistory(rows.length < 75);
    });
  }
  const [selectedDeal, setSelectedDeal] = useState('');
  const [points, setPoints] = useState<{ balance: number; held?: number; entries: Point[] }>({ balance: 0, entries: [] });
  const [message, setMessage] = useState('');
  const [threads, setThreads] = useState<AiTurn[][]>([[]]);
  const [threadIndex, setThreadIndex] = useState(0);
  const turns = threads[threadIndex];
  const [assistantPending, setAssistantPending] = useState('');
  const [assistantBalance, setAssistantBalance] = useState<number>();
  const [fullReader, setFullReader] = useState(false);
  const [question, setQuestion] = useState('');
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [rating, setRating] = useState(0);
  const currentDeal = deals.find(deal => deal._id === selectedDeal);
  const [profileName, setProfileName] = useState('');
  const [avatar, setAvatar] = useState('');

  const taskLock = useRef(false);
  async function run(task: () => Promise<void>) {
    if (busy || taskLock.current) return;
    taskLock.current = true; setBusy(true); setNotice('');
    try { await task(); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Có lỗi xảy ra.'); }
    finally { taskLock.current = false; setBusy(false); }
  }
  function clearSecrets() {
    setPassword(''); setConfirmation('');
  }
  function open(next: Page) {
    if (page !== next && (page === 'login' || page === 'register')) clearSecrets();
    if (next === page) return;
    if (page === 'chat') activeChat.current = '';
    if (next === 'register') setRegistrationStep(1);
    const switchingForms = (next === 'login' || next === 'register') && (page === 'login' || page === 'register');
    if (next === 'home' || next === 'welcome') history.current = [];
    else if (!switchingForms) history.current.push({ page, listing: page === 'detail' ? doc : undefined,
      person: page === 'profile' ? profilePerson : undefined });
    setNotice(''); setMessage(''); go(next);
  }
  function back() {
    if (page === 'register' && registrationStep === 2) {
      if (!busy) { setNotice(''); setRegistrationStep(1); }
      return true;
    }
    if (page === 'login' || page === 'register') {
      clearSecrets();
      if (!['login','register'].includes(history.current.at(-1)?.page || '')) {
        afterLogin.current = 'home'; pendingSave.current = undefined;
      }
    }
    if (page === 'chat') activeChat.current = '';
    const previous = history.current.pop();
    if (!previous) return false;
    if (latestPage && previous.page === 'home') catalog.current.y = 0;
    if (previous.listing) setDoc(previous.listing);
    if (previous.person) setProfilePerson(previous.person);
    setNotice(''); setMessage(''); go(previous.page);
    return true;
  }
  useEffect(() => {
    scroll.current?.scrollTo({ y: catalogPage ? catalog.current.y : 0, animated: false });
  }, [page]);

  function secured(next: Page) {
    if (!me) { afterLogin.current = next; open('login'); return; }
    open(next);
  }
  function openAssistant() {
    secured('assistant');
  }
  useEffect(() => {
    if (page !== 'assistant' || !token) return;
    let active = true;
    void api<{ balance: number }>('/points').then(({ balance }) => {
      if (active) setAssistantBalance(balance);
    }).catch(() => {});
    return () => { active = false; };
  }, [page, token, api]);
  function askAssistant(value: string) {
    const input = value.trim();
    if (!input || busy || assistantPending) return;
    setAssistantPending(input);
    setQuestion('');
    const session = token;
    void run(async () => {
      try {
        const reply = await api<Omit<AiTurn, 'question'> & { balance?: number }>('/ai/chat', 'POST', {
          question: input, history: turns.slice(-4).map(({ question, answer }) => ({ question, answer })),
        });
        if (currentToken.current !== session) return;
        setThreads(current => current.map((thread,i) => i === threadIndex ? [...thread, { question: input, ...reply }] : thread));
        if (reply.balance !== undefined) setAssistantBalance(reply.balance);
      } catch (error) {
        if (currentToken.current === session) setQuestion(input);
        throw error;
      } finally {
        if (currentToken.current === session) setAssistantPending('');
      }
    });
  }
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', back);
    return () => subscription.remove();
  }, [page, registrationStep, busy]);
  useEffect(() => {
    if (!restoredUser) return;
    setRegion(restoredUser.region);
    setDiscovery(initialDiscoveryFilters);
    go('home');
  }, [restoredUser]);
  useEffect(() => {
    const previous = previousToken.current;
    previousToken.current = token;
    if (!previous || token) return;
    setThreads([[]]); setThreadIndex(0); setAssistantPending(''); setAssistantBalance(undefined); setQuestion(''); setDeals([]); setOlderDeals([]); setEndHistory(false); setSelectedDeal(''); setList([]); setContacts([]); setContactQuery(''); setDealFilter(''); setMessages([]);
    setMessage(''); setChatAttachment(undefined); setChatDocument(null); setProfilePerson(undefined); setPoints({ balance: 0, entries: [] }); publishDraft.reset(); setPublishChecked(false); setEditing('');
    setProfileName(''); setAvatar(''); setEducation(emptyEducation); setEvidence(''); setReason(''); setRating(0); setPlace(''); setAppointment(null);
    drafts.current.clear(); setCollection(undefined); clearCatalog(); catalog.current.path = ''; activeChat.current = ''; libraryDirty.current = false; setLibrary(emptyLibrary); setLibraryFilter(''); setLibraryQuery(''); setModerationNotices([]);
    afterLogin.current = 'home'; history.current = []; go(desktop ? 'home' : 'welcome');
  }, [token, desktop]);
  useEffect(() => {
    if (!catalogPage || me?.role === 'admin') return;
    let alive = true;
    const requestedSort = latestOnly || latestPage ? 'recent' : discovery.sort;
    const params = new URLSearchParams({
      region, scope: scope === 'national' ? 'network' : 'local', sort: requestedSort,
    });
    const keyword = q.trim();
    if (keyword) params.set('q', keyword);
    if (filter) params.set('type', filter);
    if (category) params.set('category', category);
    if (discovery.school) params.set('school', discovery.school);
    if (discovery.schoolRegion) params.set('schoolRegion', discovery.schoolRegion);
    if (me?.schoolId) params.set('viewerSchool', me.schoolId);
    const showNewest = !keyword && !filter && !category && !discovery.schoolRegion && !latestOnly && !latestPage;
    const featured = showNewest && featuredType;
    if (featured) params.set('type', featured);
    const path = '/documents?' + params.toString();
    if (catalog.current.path === path && catalog.current.offset && catalog.current.y > 0) return;
    const cursor = catalog.current = { path, offset: 0, loading: false, y: 0 };
    setCatalogState('loading');
    setMore('end');
    const timeout = setTimeout(() => {
      const results = api<Listing[]>(path + '&limit=24');
      const mostRecent = new URLSearchParams(params);
      mostRecent.set('sort', 'recent');
      if (featured) mostRecent.delete('type');
      const recentResults = !showNewest ? Promise.resolve([]) : requestedSort === 'recent' && !featured ? results :
        api<Listing[]>('/documents?' + mostRecent.toString() + '&limit=8').catch(() => []);
      void Promise.all([results, recentResults]).then(([rows, recent]) => {
        if (alive) { cursor.offset = rows.length; setMore(rows.length < 24 ? 'end' : 'ready'); setItems(rows); setNewest(recent.slice(0, 8)); setCatalogState('ready'); }
      }).catch(() => { if (alive) { setItems([]); setNewest([]); setCatalogState('error'); } });
    }, keyword ? 230 : 0);
    return () => { alive = false; clearTimeout(timeout); };
  }, [page, region, scope, filter, featuredType, category, catalogRefresh, me?.role, me?.schoolId, api, q, discovery, latestOnly, latestPage, catalogPage]);
  useEffect(() => {
    if (page !== 'detail' || doc.status !== 'approved' || doc.type === 'digital' || doc.fulfilled || doc.id.startsWith('sample')) return;
    let active = true;
    void api<Listing>('/documents/' + encodeURIComponent(doc.id)).then(latest => {
      if (active) setDoc(current => current.id === latest.id ? latest : current);
    }).catch(() => {});
    return () => { active = false; };
  }, [api, page, doc.id, doc.type, doc.status, doc.fulfilled]);
  function mergeMessages(rows: Message[]) {
    setMessages(existing => {
      const all = new Map(existing.map(m => [m._id, m]));
      for (const m of rows) all.set(m._id, m);
      return [...all.values()].sort((a,b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a._id.localeCompare(b._id));
    });
    if (rows.length < 100) setChatEnd(true);
  }
  async function olderMessages() {
    const rows = await api<Message[]>('/chat/' + peer.id + '?before=' + messages[0]._id);
    if (currentToken.current === token && activeChat.current === peer.id) mergeMessages(rows);
  }
  useEffect(() => {
    if (!token || page !== 'chat') return;
    setMessage(drafts.current.get(peer.id) || '');
  }, [token, page, peer.id]);
  useEffect(() => {
    if (!token || page !== 'chat') return;
    let alive = true;
    activeChat.current = peer.id;
    let fetching = false;
    const refresh = async () => {
      if (fetching) return;
      fetching = true;
      try {
        const rows = await api<Message[]>('/chat/' + peer.id);
        if (alive) { mergeMessages(rows); setChatState('ready'); }
      } catch { if (alive) setChatState('error'); }
      finally { fetching = false; }
    };
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => { alive = false; clearInterval(interval); };
  }, [token, page, peer.id, chatRetry, api]);
  const authenticate = () => run(async () => {
    if (page === 'register' && password !== confirmation) throw new Error('Mật khẩu xác nhận chưa khớp.');
    if (page === 'register' && !registration.schoolId) throw new Error('Vui lòng chọn khu vực và trường.');
    const response = page === 'register'
      ? await signIn('register', { name, email, password, ...registration })
      : await signIn('login', { email, password });
    setRegistration(emptyEducation); setRegion(response.user.region); setDiscovery(initialDiscoveryFilters); setPassword(''); setConfirmation('');
    const toSave = pendingSave.current;
    pendingSave.current = undefined;
    const destination = afterLogin.current;
    afterLogin.current = 'home'; history.current = destination === 'home' ? [] : [{ page: 'home' }];
    setNotice(''); go('home');
    if (response.user.role === 'student' && destination !== 'home') {
      await loadWorkspaceData(destination, response.token);
      go(destination);
    }
    if (toSave && response.user.role === 'student' && !response.user.saved.includes(toSave)) {
      await api('/documents/' + toSave + '/save','POST',{saved:true},response.token);
      updateUser({...response.user,saved:[...response.user.saved,toSave]});
      libraryDirty.current = true;
      setNotice('Đã lưu vào thư viện.');
    }
  });
  async function pick(camera = false): Promise<string | undefined> {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Hãy cấp quyền camera để chụp bìa sách.');
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], base64: true, quality: 0.45 };
    const result = camera ? await ImagePicker.launchCameraAsync({...options, cameraType: ImagePicker.CameraType.back}) : await ImagePicker.launchImageLibraryAsync(options);
    const value = result.assets?.[0];
    if (result.canceled || !value?.base64) return;
    const mime = value.base64.startsWith('/9j/') ? 'jpeg' : value.base64.startsWith('iVBORw0KGgo') ? 'png'
      : value.base64.startsWith('UklGR') ? 'webp' : undefined;
    if (!mime) throw new Error('Hãy chọn ảnh JPG, PNG hoặc WebP.');
    const encoded = 'data:image/' + mime + ';base64,' + value.base64;
    if (encoded.length > 4_000_000) throw new Error('Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn.');
    return encoded;
  }
  function loadList(path: string, next: Page) { void run(async () => { setList(await api<Listing[]>(path)); open(next); }); }
  const logout = () => void run(signOut);
  async function loadWorkspaceData(destination: Page, session = token) {
    if (destination === 'saved') {
      const data = await api<LibraryData>('/documents/library', 'GET', undefined, session);
      libraryDirty.current = false;
      setLibrary(data);
    }
    if (destination === 'inbox') setContacts(await api<Conversation[]>('/chat', 'GET', undefined, session));
    if (destination === 'wallet') setPoints(await api<typeof points>('/points', 'GET', undefined, session));
    if (destination === 'deals' || destination === 'notifications') {
      const [rows, notices] = await Promise.all([api<Deal[]>('/deals', 'GET', undefined, session),
        destination === 'notifications' ? api<ModerationNotice[]>('/notifications/moderation', 'GET', undefined, session) : Promise.resolve([])]);
      setDeals(rows); setModerationNotices(notices);
    }
  }
  function openWorkspacePage(destination: Page) {
    if (!me) { secured(destination); return; }
    if (destination === 'inbox') setContactQuery('');
    void run(async () => { await loadWorkspaceData(destination); open(destination); });
  }
  function openInbox() {
    openWorkspacePage('inbox');
  }
  function openDeal(id: string) { setSelectedDeal(id); open('dealProgress'); }
  function showDeals(destination: 'deals' | 'notifications' = 'deals') { openWorkspacePage(destination); }
  const draftKey = 'edushare:post:' + me?.id;
  const [draftHint, setDraftHint] = useState<'restored' | 'error' | ''>('');
  useEffect(() => {
    if (page !== 'publish' || editing || !me || form === blank) return;
    const {title, subject, description, cost, category, condition} = form;
    const saved = {type, title, subject, description, cost, category, condition};
    const write = title || subject || description || cost || condition
      ? AsyncStorage.setItem(draftKey, JSON.stringify(saved)) : AsyncStorage.removeItem(draftKey);
    void write.catch(() => setDraftHint('error'));
  }, [page, editing, draftKey, type, form]);
  function startPublish() {
    if (page !== 'publish' && page !== 'preview') {
      publishDraft.reset(); setPublishChecked(false); setEditing(''); setChangingLegacyMode(false); setType('digital');
      setDraftHint('');
      if (me) {
        void run(async () => {
          let draft;
          try { draft = JSON.parse(await AsyncStorage.getItem(draftKey) || 'null'); } catch {}
          if (token !== currentToken.current) return;
          const keys = ['title','subject','description','category','cost','condition'] as const;
          if (draft && isPublishedListingType(draft.type) && keys.every(key => typeof draft[key] === 'string')) {
            const restored = {...blank};
            for (const key of keys) restored[key] = draft[key];
            publishDraft.reset(restored);
            setType(draft.type);
            setDraftHint('restored');
          }
          open('publish');
        });
        return;
      }
    }
    secured('publish');
  }
  async function sendMessage() {
    const draft = message.trim();
    if (!draft && !chatAttachment) return;
    const recipient = peer.id;
    const upload = chatAttachment && { kind: chatAttachment.kind, name: chatAttachment.name, base64: chatAttachment.base64 };
    const sent = await api<Message>('/chat/' + recipient, 'POST', { text: draft, doc: chatListing?.id, attachment: upload });
    if (currentToken.current !== token) return;
    setContacts(rows => {
      const existing = rows.find(row => row.id === recipient);
      if (sent.createdAt && existing?.lastMessage?.createdAt && existing.lastMessage.createdAt > sent.createdAt) return rows;
      const summary = sent.text || (sent.attachment?.kind === 'image' ? 'Ảnh đính kèm' : 'Tệp: ' + (sent.attachment?.name || ''));
      return [{ ...peer, lastMessage: { text: summary.slice(0, 180), from: sent.from, createdAt: sent.createdAt } },
        ...rows.filter(row => row.id !== recipient)];
    });
    if (drafts.current.get(recipient)?.trim() === draft) drafts.current.delete(recipient);
    if (activeChat.current !== recipient) return;
    setMessage(current => current.trim() === draft ? '' : current);
    setChatAttachment(current => current === chatAttachment ? undefined : current);
    setMessages(rows => rows.some(row => row._id === sent._id) ? rows : [...rows, sent]);
  }
  const connected = useRealtime(token, event => {
    unread.refresh();
    if (event === 'chat:changed') {
      const recipient = peer.id;
      if (page === 'chat') void api<Message[]>('/chat/' + recipient).then(rows => {
        if (currentToken.current === token && activeChat.current === recipient) mergeMessages(rows);
      }).catch(() => {});
      if (page === 'inbox' || page === 'chat') void api<Conversation[]>('/chat').then(rows => {
        if (currentToken.current === token) setContacts(rows);
      }).catch(() => {});
    } else void api<Deal[]>('/deals').then(rows => {
      if (currentToken.current === token) setDeals(rows);
    }).catch(() => {});
  });
  const unread = useUnread(api, me?.role === 'student' ? me.id : undefined, page, peer.id, messages, connected);
  useEffect(() => {
    if (page !== 'chat' || chatDocument) return;
    const id = [...messages].reverse().find(item => item.doc)?.doc;
    if (!id) return;
    let active = true;
    void api<Listing>('/documents/' + encodeURIComponent(id)).then(item => { if (active) setChatDocument(item); }).catch(() => {});
    return () => { active = false; };
  }, [page, messages, chatDocument, api]);
  const fulfilledIds = new Set(deals.filter(deal => deal.status === 'completed').map(deal => deal.doc));
  function withAvailability(value: Listing) {
    return !value.fulfilled && fulfilledIds.has(value.id) ? { ...value, fulfilled: true } : value;
  }
  function bookListing(listing = doc) {
    if (listing.reservation) { setNotice(price(listing)); return; }
    if (withAvailability(listing).fulfilled) { setNotice('Tài liệu đã được giao.'); return; }
    if (!listing.owner) return;
    if (me && listing.owner.id === me.id) { setNotice('Đây là tài liệu của bạn.'); return; }
    if (me && listing.owner.region !== me.region) { setNotice('Tài liệu này giao nhận tại ' + listing.owner.region + '. Hãy chọn tài liệu cùng khu vực với trường của bạn.'); return; }
    if (listing.type !== 'points' && listing.type !== 'sale') { setNotice('Bài này dùng hình thức giao dịch cũ.'); return; }
    setDoc(listing); setPlace(''); setAppointment(null); secured('appointment');
  }
  function saveListing(listing: Listing) {
    if (!me) { pendingSave.current = listing.id; secured(page === 'home' ? 'home' : 'detail'); return; }
    void run(async () => {
      const { saved } = await api<{ saved: boolean }>('/documents/' + listing.id + '/save', 'POST', { saved: !me.saved.includes(listing.id) });
      libraryDirty.current = true;
      const ids = saved ? [...me.saved, listing.id] : me.saved.filter(id => id !== listing.id);
      updateUser({ ...me, saved: ids });
      if (page === 'saved') setLibrary(current => ({
        ...current, saved: ids,
        rows: saved || current.acquired.includes(listing.id) || current.recent.includes(listing.id)
          ? current.rows : current.rows.filter(row => row.id !== listing.id),
      }));
    });
  }
  function reportListing() { setReason(''); setEvidence(''); secured('report'); }
  useEffect(() => {
    if (!desktop && page === 'detail' && doc.status === 'approved' && !doc.id.startsWith('sample')) {
      rememberView(me?.id, doc.id);
    }
  }, [desktop, page, doc.id, doc.status, me?.id]);

  function showListing(value: Listing, batch?: string) {
    if (me && value.owner?.id !== me.id && value.status === 'approved' && !value.id.startsWith('sample')) {
      const kind = page === 'home' && q.trim() ? 'search' : 'view';
      void api('/recommendations/events', 'POST', { doc: value.id, kind, batch }).catch(() => {});
    }
    setFullReader(false); setDoc(value); open('detail');
  }
  function chooseCatalogRegion(value: string) {
    if (value !== region) setDiscovery(current => ({ ...current, school: '', schoolRegion: current.schoolRegion ? value : '' }));
    setRegion(value);
  }
  function clearCatalog() { setFeaturedType(''); catalog.current.y = 0; setScope('national'); setQ(''); setFilter(''); setCategory(''); setDiscovery(initialDiscoveryFilters); setLatestOnly(false); }
  function submitSearch() {
    catalog.current.y = 0; setFilter(''); setCategory(''); setDiscovery(initialDiscoveryFilters); setLatestOnly(false);
    if (page !== 'home') open('home');
  }
  function openDocumentFile(download = false) {
    if (busy) return;
    const popup = Platform.OS === 'web' && !download ? window.open('about:blank', '_blank') : null;
    if (popup) popup.opener = null;
    void run(async () => {
      try {
        const target = doc.id.startsWith('sample') ? { url: doc.fileUrl } :
          await api<{ url?: string; path?: string }>('/documents/' + doc.id + '/open', 'POST', { download });
        const url = target.url || (target.path && endpoint + target.path);
        if (!url) throw new Error('Chưa có tệp tài liệu.');
        if (me) libraryDirty.current = true;
        if (download) {
          const format = doc.fileFormat || 'pdf';
          const filename = doc.fileName?.split(/[\\/]/).pop() || 'tai-lieu.' + format;
          await downloadDocument(url, filename, doc.id, format, !!target.path);
        } else if (popup) popup.location.replace(url);
        else await Linking.openURL(url);
      } catch (error) {
        popup?.close();
        throw error;
      }
    });
  }
  useEffect(() => {
    if (!token || !['deals', 'notifications', 'dealProgress', 'handoff', 'review'].includes(page)) return;
    let alive = true;
    const refresh = () => void api<Deal[]>('/deals').then(rows => { if (alive) setDeals(rows); }).catch(() => {});
    refresh();
    const timer = setInterval(refresh, 4000);
    return () => { alive = false; clearInterval(timer); };
  }, [token, page]);
  useEffect(() => {
    if (page === 'handoff' && currentDeal && currentDeal.status !== 'scheduled') {
      if (!back()) go('dealProgress');
    }
  }, [page, currentDeal?.status]);
  function showPeer(user: PublicUser) {
    setProfilePerson(user);
    open('profile');
  }
  function startChat(user: PublicUser, listing: Listing | null = null) {
    if (user.id.startsWith('sample')) { setNotice('Hãy chọn tài liệu đã lưu trên máy chủ để nhắn tin.'); return; }
    if (page === 'chat' && peer.id === user.id) return;
    setChatState('loading'); activeChat.current = user.id; setChatEnd(false); setPeer(user); setChatDocument(listing); setMessages([]); setMessage(''); setChatAttachment(undefined); secured('chat');
  }
  useEffect(() => {
    if (!token || page !== 'chat') return;
    let alive = true;
    void api<Conversation[]>('/chat').then(rows => { if (alive) setContacts(rows); }).catch(() => {});
    void api<Deal[]>('/deals').then(rows => { if (alive) setDeals(rows); }).catch(() => {});
    return () => { alive = false; };
  }, [token, page, api]);
  useEffect(() => {
    if (!token || page !== 'saved' || !libraryDirty.current) return;
    let alive = true;
    void api<LibraryData>('/documents/library').then(data => {
      if (!alive) return;
      libraryDirty.current = false;
      setLibrary(data);
    }).catch(error => { if (alive) setNotice(error instanceof Error ? error.message : 'Chưa tải được thư viện.'); });
    return () => { alive = false; };
  }, [token, page, api]);
  function editListing(item: Listing) {
    const legacy = !isPublishedListingType(item.type);
    setEditing(item.id); setChangingLegacyMode(legacy); setPublishChecked(false);
    setType(isPublishedListingType(item.type) ? item.type : 'points');
    publishDraft.reset({ title: item.title, subject: item.subject, category: item.type === 'digital' ? '' : item.category,
      description: item.description, condition: item.condition || '', cover: item.cover || '',
      cost: legacy ? '' : String(item.price), fileUrl: item.fileUrl || '', fileName: item.fileName || '', fileData: '' });
    open('publish');
  }
  function chooseType(value: PublishedListingType) {
    if (scanBusy || value === type) return;
    if (value === 'digital') publishDraft.clearSuggestions();
    if (value === 'sale' || value === 'points') formField('cost')('');
    setType(value);
  }
  const validateDraft = () => validatePublish(form, type, Boolean(editing && form.fileName));
  function previewDraft() {
    setPublishChecked(true);
    setNotice('');
    if (!Object.keys(validateDraft()).length) open('preview');
    else {
      setNotice('Vui lòng kiểm tra các mục được đánh dấu trong biểu mẫu.');
      scroll.current?.scrollTo({ y: 0, animated: true });
    }
  }
  const submit = () => run(async () => {
    if (Object.keys(validateDraft()).length) {
      setPublishChecked(true);
      back();
      return;
    }
    await api(editing ? '/documents/' + editing : '/documents', editing ? 'PATCH' : 'POST', {
      title: form.title, subject: form.subject, category: listingCategory(type, form.category), description: form.description,
      type, price: type === 'sale' || type === 'points' ? Number(form.cost) : 0, cover: type === 'digital' ? undefined : form.cover || undefined,
      fileUrl: type === 'digital' ? form.fileUrl.trim() || undefined : undefined,
      file: type === 'digital' ? form.fileData || undefined : undefined,
      fileName: type === 'digital' ? form.fileName || undefined : undefined,
      condition: type === 'digital' ? undefined : form.condition,
    });
    if (!editing) await AsyncStorage.removeItem(draftKey).catch(() => {});
    publishDraft.reset(); setPublishChecked(false); setEditing('');
    while (['publish','preview'].includes(history.current.at(-1)?.page || '')) history.current.pop();
    setNotice(''); go('posted');
  });
  function card(value: Listing, press?: () => void) {
    return <Pressable key={value.id} style={styles.card} onPress={press || (() => showListing(value))}>
      <Cover doc={value} /><View style={styles.flex}><Text documentTitle style={styles.bold}>{value.title}</Text><Text style={styles.small}>{value.owner?.name}</Text><Text style={styles.small}>{value.owner?.school}</Text><Text style={styles.price}>{price(withAvailability(value))}</Text></View>
    </Pressable>;
  }
  const available = (item: Listing) => !item.fulfilled && !fulfilledIds.has(item.id);
  const matches = items.filter(available);
  if (me?.role === 'admin') return <AdminConsole api={api} endpoint={endpoint} me={me} logout={logout} logoutBusy={busy} logoutError={notice} />;
  if (page === 'welcome' || page === 'login' || page === 'register') {
    const leaveAuth = () => {
      if (page === 'register' && registrationStep === 2) { back(); return; }
      const previous = history.current.at(-1)?.page;
      if (previous !== 'login' && previous !== 'register') afterLogin.current = 'home';
      if (!back()) { pendingSave.current = undefined; open('welcome'); }
    };
    return <AuthScreen key={page} page={page} desktop={desktop} open={open} step={registrationStep} leaveAuth={leaveAuth}
      nextStep={() => { setNotice(''); setRegistrationStep(2); }}
      name={name} setName={setName} email={email} setEmail={value => { setNotice(''); setEmail(value); }} password={password} setPassword={value => { setNotice(''); setPassword(value); }}
      confirmation={confirmation} setConfirmation={setConfirmation} education={registration} setEducation={setRegistration} notice={notice} busy={busy} authenticate={authenticate} />;
  }
  function openProfileEditor(destination: 'edit' | 'education') {
    if (!me) return;
    setProfileName(me.name);
    setAvatar(me.avatar || '');
    setEducation({ region: academicRegions.find(item => item.name === me.region)?.id || '', schoolId: me.schoolId || '',
      majorId: me.majorId, specializationId: me.specializationId, customSchool: me.customSchool, customMajor: me.customMajor });
    open(destination);
  }
  const heading: Partial<Record<Page, string>> = { collection: collection?.title, login: 'Đăng nhập', register: 'Đăng ký', detail: 'Chi tiết tài liệu', publish: editing ? 'Sửa tài liệu' : 'Đăng tài liệu mới', preview: 'Xem trước bài đăng', posted: 'Đã gửi duyệt', account: 'Cá nhân & Ví điểm', saved: !desktop && libraryFilter === 'saved' ? 'Tài liệu đã lưu' : 'Thư viện của tôi', mine: 'Bài đăng của tôi', deals: 'Lịch sử giao dịch', appointment: 'Đặt lịch nhận', wallet: 'Ví điểm', inbox: 'Tin nhắn', chat: peer.name, profile: 'Hồ sơ Uy tín & Đánh giá', assistant: 'Trợ lý EduShare AI', report: 'Báo cáo tài liệu', edit: 'Chỉnh sửa hồ sơ', education: 'Khu vực, Trường & Ngành', review: 'Đánh giá giao dịch', region: 'Khu vực giao dịch', notifications: 'Thông báo', dealProgress: 'Tiến trình giao dịch', handoff: 'Mã QR giao nhận', reportSent: 'Đã gửi báo cáo', community: 'Cộng đồng' };
  const destinations: Destination[] = [
    { key: 'home', label: 'Trang chủ', icon: 'home-outline', open: () => { clearCatalog(); open('home'); scroll.current?.scrollTo({ y: 0 }); } },
    { key: 'saved', label: 'Thư viện', icon: 'bookmark-outline', open: () => { setLibraryFilter(''); setLibraryQuery(''); openWorkspacePage('saved'); } },
    { key: 'publish', label: 'Đăng tài liệu', icon: 'add-circle-outline', open: startPublish },
    { key: 'deals', label: 'Giao dịch', icon: 'swap-horizontal-outline', open: () => showDeals() },
    { key: 'inbox', label: 'Tin nhắn', icon: 'chatbubble-outline', open: () => openWorkspacePage('inbox') },
    { key: 'community', label: 'Cộng đồng', icon: 'people-outline', open: () => secured('community') },
    { key: 'assistant', label: 'Trợ lý AI', icon: 'sparkles-outline', open: openAssistant },
    { key: 'account', label: 'Cá nhân', icon: 'person-outline', open: () => secured('account') },
  ];
  const active = ['preview', 'posted'].includes(page) ? 'publish' : ['edit', 'education', 'mine', 'wallet', 'profile'].includes(page) ? 'account' :
    page === 'collection' ? 'home' : page === 'detail' ? (history.current.at(-1)?.page === 'saved' ? 'saved' : 'home') : page === 'chat' ? 'inbox' : ['appointment', 'dealProgress', 'handoff', 'review'].includes(page) ? 'deals' : page;
  const hasFooter = desktop && ['home','saved','account','detail','community','deals','mine','wallet','collection'].includes(page);
  const isWidePage = ['home', 'saved', 'community', 'account','publish','detail','deals','collection','region'].includes(page);
  const sitePage = ['mine', 'deals', 'region', 'inbox', 'community', 'account', 'edit', 'education', 'publish', 'wallet', 'detail', 'appointment', 'dealProgress', 'handoff', 'review', 'profile'].includes(page);
  const dealHeading = page === 'dealProgress' || page === 'handoff' || page === 'review';
  const compactHeading = dealHeading || page === 'profile';
  const largeHeading = ['collection', 'mine', 'wallet', 'deals', 'region', 'inbox', 'edit', 'education'].includes(page);
  const ownHeading = page === 'publish' || page === 'community' || page === 'account' || page === 'detail' || compactHeading || largeHeading;
  const goBack = () => { if (!back()) open('home'); };
  const saveProfile = () => {
    if (!me) return;
    void run(async () => {
      if (!education.schoolId) throw new Error('Vui lòng chọn khu vực và trường.');
      const user = await api<User>('/me', 'PATCH', {
        ...(page === 'edit' ? { name: profileName, avatar: avatar || undefined } : {}), education,
      });
      updateUser(user);
      if (user.region !== me.region) chooseCatalogRegion(user.region);
      if (!back()) open('account');
    });
  };
  const pickDocument = () => void run(async () => {
    const selected = await DocumentPicker.getDocumentAsync({ type: Object.values(documentFileTypes), multiple: false, copyToCacheDirectory: true });
    if (selected.canceled || !selected.assets[0]) return;
    const picked = selected.assets[0];
    const data = await readDocumentFile(picked);
    publishDraft.setFile(data, picked.name);
  });
  const visibleDeals = !dealFilter ? deals : deals.filter(deal =>
    deal.status === dealFilter || (dealFilter === 'scheduled' && deal.status === 'waiting'));
  const contactTerm = searchable(contactQuery.trim());
  const threadsWithPeer: Conversation[] = desktop && page === 'chat' && !contacts.some(row => row.id === peer.id)
    ? [peer, ...contacts] : contacts;
  const visibleContacts = contactTerm ? threadsWithPeer.filter(user =>
    searchable(user.name).includes(contactTerm) || searchable(user.lastMessage?.text || '').includes(contactTerm)) : threadsWithPeer;
  const relatedDeal = page === 'chat' ? deals.find(deal =>
    deal.counterparty?.id === peer.id && (!chatDocument || deal.doc === chatDocument.id) &&
      ['requested', 'scheduled', 'waiting'].includes(deal.status)) : undefined;
  const chatListing = chatDocument && !withAvailability(chatDocument).fulfilled ? chatDocument : null;
  const viewerRegion = me?.region || region;
  const detailDocument = withAvailability(doc);
  const outsideRegion = !!doc.owner?.region && doc.owner.region !== viewerRegion;
  const digital = doc.type === 'digital';
  const bookable = chatListing && !chatListing.reservation && chatListing.owner?.id === peer.id && (chatListing.type === 'sale' || chatListing.type === 'points') &&
    chatListing.status === 'approved' && chatListing.owner.region === viewerRegion;

  const wideDetail = desktop && width >= 1080 && page === 'detail' && !digital;
  const tradeActions = page === 'detail' && (doc.type === 'sale' || doc.type === 'points') && doc.owner && doc.owner.id !== me?.id && doc.status === 'approved' && <DocumentActions inline={wideDetail}>
      <DocumentAction label="Chat" icon="chatbubble-outline" outline onPress={() => startChat(doc.owner, doc)} />
      <DocumentAction label={detailDocument.fulfilled ? 'Đã giao nhận' : detailDocument.reservation ? price(detailDocument) : outsideRegion ? 'Đặt hẹn chỉ trong nội vùng' :
        doc.type === 'sale' ? 'Đặt mua & giao nhận' : 'Dùng EduPoints & hẹn nhận'}
        wide icon="calendar-outline" onPress={() => bookListing()} disabled={!!detailDocument.fulfilled || !!detailDocument.reservation || outsideRegion || busy} />
    </DocumentActions>;
  const inbox = <InboxScreen desktop={desktop} selected={page === 'chat' ? peer.id : undefined}
    onBrowse={destinations[0].open} contactQuery={contactQuery} setContactQuery={setContactQuery}
    contacts={visibleContacts} startChat={startChat} viewerId={me?.id} />;
  const content = (
    page === 'chat' ? <ChatScreen desktop={desktop} key={peer.id} peer={peer} listing={chatListing} onOpen={showListing} deal={relatedDeal}
      onDeal={openDeal} canBook={!!bookable} onBook={() => { if (chatListing) bookListing(chatListing); }}
      onBack={goBack} onProfile={() => showPeer(peer)} messages={messages} viewerId={me?.id}
      message={message} setMessage={text => { drafts.current.set(peer.id, text); setMessage(text); }}
      older={!chatEnd && messages.length >= 100 ? () => void run(olderMessages) : undefined} attachment={chatAttachment} setAttachment={setChatAttachment} token={token}
      state={chatState} retry={()=>retryChat(n=>n+1)} busy={busy} notice={notice} onSend={() => void run(sendMessage)} /> :
    page === 'assistant' ? <StudyAssistant key={threadIndex} conversations={desktop ? threads : undefined} active={threadIndex}
      selectThread={index => {
        if (busy || index === threadIndex) return;
        if (index === threads.length) setThreads(rows => [...rows, []]);
        setThreadIndex(index); setQuestion(''); setNotice('');
      }} question={question} change={setQuestion} turns={turns}
      busy={busy} pending={assistantPending} notice={notice} balance={assistantBalance ?? me?.points}
      submit={askAssistant} onBack={goBack} onWallet={() => openWorkspacePage('wallet')}
      onSource={id => void run(async () => showListing(await api<Listing>('/documents/' + encodeURIComponent(id))))} /> :
    page === 'detail' && digital ? <>
      <DocumentHeader doc={doc} onReport={doc.status === 'approved' ? reportListing : undefined} saved={!!me?.saved.includes(doc.id)} onBack={goBack} onSave={() => saveListing(doc)} busy={busy} />
      {!!notice && <View style={styles.siteFooterInner}>
        <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>
      </View>}
      <StudyScreen key={doc.id + me?.id} readerId={me?.id} doc={doc} api={api} signedIn={!!me} onSignIn={() => secured('detail')} onProfile={showPeer}
        fullReader={fullReader} onFullReader={setFullReader} />
      <DocumentActions>
        <DocumentAction label={doc.studyAvailable ? 'Đọc toàn văn tài liệu' : 'Mở tệp'}
          icon={doc.studyAvailable ? 'book-outline' : 'open-outline'} outline reader
          onPress={() => doc.studyAvailable ? setFullReader(true) : openDocumentFile()} disabled={busy || doc.status !== 'approved'} />
        <DocumentAction label="Tải xuống miễn phí" icon="download-outline" reader
          disabled={busy || doc.status !== 'approved'} onPress={() => openDocumentFile(true)} />
      </DocumentActions>
    </> :
    <>
    {page === 'detail' && <DocumentHeader doc={doc} onReport={doc.status === 'approved' ? reportListing : undefined} saved={!!me?.saved.includes(doc.id)} onBack={goBack} onSave={() => saveListing(doc)} busy={busy} />}
    {compactHeading && <View style={[styles.siteFooterInner, styles.siteHeading]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={styles.siteBack}>
        <Ionicons name="arrow-back" size={18} color={palette.ink} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.siteTitle}>{heading[page]}</Text>
      <View style={styles.siteBackSpacer} />
    </View>}
    <ScrollView ref={scroll} scrollEventThrottle={80} onScroll={({ nativeEvent: e }) => {
        if (!catalogPage || catalogState !== 'ready') return;
        catalog.current.y = Math.max(0, e.contentOffset.y);
        if (more === 'ready' && e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 300) void loadMore();
      }} keyboardShouldPersistTaps="handled" style={styles.webScroll}
      contentContainerStyle={desktop ? {flexGrow: 1} : undefined}>
      <View style={[styles.content, desktop && {flexGrow: 1}, desktop && (isWidePage ? styles.webWide : styles.webPage), !desktop && sitePage && styles.sitePage, desktop && sitePage && !isWidePage && styles.webForm, !desktop && width < 390 && {paddingHorizontal:14}]}>
      {largeHeading && <View style={styles.pageHeading}>
        <View style={styles.siteHeading}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={[styles.pageHeadingButton, !desktop && {borderRadius: 20, borderWidth: 0, backgroundColor: palette.tint}]}>
            <Ionicons name="arrow-back" size={18} color={palette.ink} />
          </Pressable>
          <Text accessibilityRole="header" aria-level={1} style={[styles.pageHeadingTitle, styles.flex, {fontSize: desktop ? 26 : 22}]}>{heading[page]}</Text>
        </View>
      </View>}
      {heading[page] && !ownHeading && (desktop ? <View style={styles.webHeading}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => { if (!back()) open('home'); }} style={styles.webBack}><Ionicons name="arrow-back" size={19} color={palette.navy} /></Pressable>
        <Text accessibilityRole="header" aria-level={1} style={styles.webTitle}>{heading[page]}</Text>
      </View> : <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={styles.row}><Ionicons name="arrow-back" size={22} /><Text style={styles.heading}>{heading[page]}</Text></Pressable>)}
      {!!notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      {busy && <Text aria-live="polite" style={styles.small}>Đang xử lý…</Text>}
      {page === 'home' && !!unread.error && <Pressable accessibilityRole="button" onPress={unread.refresh}>
        <Text accessibilityLiveRegion="polite" style={styles.notice}>{unread.error} Thử lại</Text>
      </Pressable>}
      {page === 'home' && <DiscoveryHome counts={unread.counts} featuredType={featuredType} onFeatured={setFeaturedType} onCollection={openCollection} viewerName={me?.name} avatar={me?.avatar}
        viewerId={me?.id} api={api} width={width} desktop={desktop} q={q} setQ={setQ} filter={filter} scope={scope} category={category}
        discovery={discovery} onDiscovery={value => {
          setDiscovery(value);
          if (value.schoolRegion) { setRegion(value.schoolRegion); setScope('local'); }
          else setScope('national');
          setLatestOnly(false);
        }}
        onSort={sort => setDiscovery(current => ({ ...current, sort }))}
        latestOnly={latestOnly} onLatest={() => setLatestOnly(value => !value)}
        onScope={value => {
          setScope(value); setLatestOnly(false);
          if (value === 'national') setDiscovery(current => ({...current, school:'', schoolRegion:''}));
        }} onFilter={value => { if (value && category && (value === 'digital') !== (category === pdfListingCategory)) setCategory('');
          setFilter(value); setLatestOnly(false); }}
        onCategory={value => { setFeaturedType(''); if (!value) setFilter('');
          else if (value && filter && (value === pdfListingCategory) !== (filter === 'digital')) setFilter('');
          setCategory(value); setLatestOnly(false); }}
        onClear={clearCatalog} catalogState={catalogState} matches={matches} newest={newest.filter(available)}
        region={region} school={me?.region === region ? me.schoolId === 'vku' ? 'ĐH VKU' : me.school : undefined} viewerRegion={me?.region || region}
        saved={me?.saved ?? []} onSave={saveListing}
        onInbox={openInbox} onNotifications={() => showDeals('notifications')} onRegion={() => open('region')}
        onRetry={() => setCatalogRefresh(n => n + 1)} onOpen={showListing} />}
      {page === 'collection' && collection && (
        latestPage && catalogState === 'loading' ? <Text style={styles.small}>Đang tải tài liệu…</Text> :
        latestPage && catalogState === 'error' ? <Button caption="Thử lại" onPress={() => setCatalogRefresh(n => n + 1)} /> :
        latestPage && !matches.length ? <Text style={styles.small}>Chưa có tài liệu mới.</Text> :
        <CollectionRows desktopWidth={desktop ? width : undefined} items={collection.title === 'Tài liệu mới' ? matches : collection.items}
          onOpen={item => showListing(item, collection.title === 'Dành cho bạn' ? collection.batch : undefined)} />
      )}
      {catalogPage && catalogState === 'ready' && more !== 'end' &&
        <Button alt caption={more === 'loading' ? 'Đang tải…' : more === 'error' ? 'Thử tải lại' : 'Xem thêm tài liệu'} disabled={more === 'loading'} onPress={() => void loadMore()} />}
      {page === 'region' && <RegionScreen desktopWidth={desktop ? width : undefined} profileRegion={me?.region} selected={region} query={regionQuery}
        setQuery={setRegionQuery} choose={value => { chooseCatalogRegion(value); setRegionQuery(''); open('home'); }} />}
      {page === 'notifications' && me && <Notifications seen={unread.seen} mark={unread.mark} notices={moderationNotices} deals={deals} onDeal={openDeal}
        onPost={id => void run(async () => {
          const mine = await api<Listing[]>('/documents/mine');
          const target = mine.find(row => row.id === id);
          if (!target) throw new Error('Bài đăng không còn khả dụng.');
          setList([target, ...mine.filter(row => row.id !== id)]); open('mine');
        })} />}
      {page === 'detail' && <DocumentScreen key={doc.id} wide={wideDetail} actions={wideDetail ? tradeActions : null} doc={detailDocument} api={api} viewerRegion={viewerRegion} saved={!!me?.saved.includes(doc.id)} busy={busy} onSave={() => saveListing(doc)} onProfile={showPeer} />}
      {page === 'detail' && doc.status === 'approved' && <SimilarDocuments
        key={doc.id + ':' + me?.id} api={api} doc={doc} viewerId={me?.id} catalog={matches}
        desktopWidth={desktop ? width : undefined} saved={me?.saved} busy={busy} onSave={saveListing}
        onOpen={(item, batch) => {
          history.current.push({ page: 'detail', listing: doc });
          showListing(item, batch);
          scroll.current?.scrollTo({ y: 0, animated: false });
        }} />}
      {page === 'appointment' && <AppointmentForm doc={doc} place={place} appointment={appointment}
        onPlace={value => { setPlace(value); setNotice(''); }}
        onTime={value => { setAppointment(value); setNotice(''); }} />}
      {page === 'deals' && <>
        <DealsScreen desktop={desktop} dealFilter={dealFilter} setDealFilter={setDealFilter}
          visibleDeals={visibleDeals} onSelectDeal={openDeal} />
        {!endHistory && closedDeals.length >= 75 && !['requested', 'scheduled'].includes(dealFilter) &&
          <Button caption="Xem thêm lịch sử" alt disabled={busy} onPress={loadOlderDeals} />}
        {me && <PreviousSwapOffers api={api} userId={me.id}
          onCompleted={() => { void api<Deal[]>('/deals').then(setDeals).catch(() => {}); }} />}
      </>}
      {page === 'dealProgress' && currentDeal && me && <DealProgress key={currentDeal._id} deal={currentDeal} viewerId={me.id} busy={busy}
        onTime={(action, time) => void run(async () => {
          const result = await api<Deal>('/deals/' + currentDeal._id + '/time', 'POST', { action, time });
          if (currentToken.current === token) setDeals(rows => rows.map(row => row._id === result._id
            ? { ...row, ...result, proposedTime: result.proposedTime, proposedBy: result.proposedBy } : row));
        })}
        onProfile={showPeer} onCancel={() => void act(currentDeal._id, 'cancel')} onHistory={() => history.current.at(-1)?.page === 'deals' ? goBack() : showDeals()} />}
      {page === 'handoff' && currentDeal && ['scheduled', 'waiting'].includes(currentDeal.status) && me && <>
        <DealSummary deal={currentDeal} />
        <DealQr key={currentDeal._id} api={api} deal={currentDeal} seller={currentDeal.seller === me.id}
          update={result => {
            libraryDirty.current = true;
            setDeals(current => current.map(deal => deal._id === result._id ? { ...deal, ...result } : deal));
          }} />
      </>}
      {page === 'review' && currentDeal && <ReviewScreen deal={currentDeal} rating={rating} setRating={setRating} message={message} setMessage={setMessage} />}
      {dealHeading && !currentDeal && <Text style={styles.small}>Không tìm thấy giao dịch.</Text>}
      {page === 'publish' && !editing && !!draftHint && <View style={styles.panel}>
        <Text style={styles.small}>{draftHint === 'error' ? 'Không lưu được bản nháp trên thiết bị.' :
          'Đã khôi phục bản nháp. Hãy chọn lại tệp hoặc ảnh bìa.'}</Text>
        {draftHint === 'restored' && <Button alt caption="Tạo bản mới" onPress={() => void run(async () => {
          await AsyncStorage.removeItem(draftKey);
          setDraftHint(''); publishDraft.reset(); setType('digital'); setPublishChecked(false);
        })} />}
      </View>}
      {(page === 'publish' || page === 'preview' || page === 'posted') && <PublishScreen onPreview={previewDraft} wide={desktop && width >= 1080} editing={!!editing} busy={busy} page={page} region={me?.region || region} school={me?.school} form={form} aiFields={aiFields} errors={publishChecked ? validateDraft() : {}}
        type={type} changingLegacyMode={changingLegacyMode} chooseType={chooseType} formField={formField} onCover={() => publishDraft.chooseCover(type)}
        onCamera={!desktop ? () => publishDraft.chooseCover(type, true) : undefined}
        onReadCover={() => publishDraft.rescan(type)} onPickFile={pickDocument}
        scanBusy={scanBusy} scanning={publishDraft.phase === 'scanning'} scanError={publishDraft.phase === 'error'} scanFeedback={publishDraft.feedback}
        onBack={goBack} onSubmit={() => void submit()} onEdit={goBack} onMine={() => loadList('/documents/mine', 'mine')} />}
      {page === 'account' && me && <AccountScreen wide={desktop && width >= 1080} api={api} me={me} onEdit={() => openProfileEditor('edit')}
        onEducation={() => openProfileEditor('education')} onSaved={() => { setLibraryFilter('saved'); setLibraryQuery(''); openWorkspacePage('saved'); }}
        onMine={() => loadList('/documents/mine', 'mine')} onDeals={() => showDeals()} onWallet={() => openWorkspacePage('wallet')}
        onLogout={logout} onPublish={startPublish} onInbox={openInbox} onReputation={() => showPeer(me)} />}
      {(page === 'edit' || page === 'education') && me && <EditProfileScreen me={me} avatar={avatar} name={profileName}
        setName={setProfileName} educationOnly={page === 'education'} education={education} setEducation={setEducation}
        onPickAvatar={() => void run(async () => { const value = await pick(); if (value) setAvatar(value); })} />}
      {page === 'saved' && <StudentLibrary data={library} selected={libraryFilter} choose={setLibraryFilter} query={libraryQuery}
        change={setLibraryQuery} onSave={saveListing} busy={busy} viewerRegion={viewerRegion} mobile={!desktop} onOpen={showListing} onBrowse={destinations[0].open} width={width} />}
      {page === 'mine' && !desktop && me && <MyPosts me={me} items={list.map(withAvailability)} onProfile={() => openProfileEditor('edit')} onOpen={showListing} onEdit={editListing} />}
      {page === 'mine' && desktop && (list.length ? list.map(item => <View key={item.id} style={styles.panel}>
        {card(item)}{!withAvailability(item).fulfilled && <Text>{status[item.status]}</Text>}{!!item.feedback && <Text style={styles.small}>{item.feedback}</Text>}
        {!withAvailability(item).fulfilled && (item.status === 'revision' ||
          (!isPublishedListingType(item.type) && ['approved', 'pending'].includes(item.status))) &&
          <Button caption={isPublishedListingType(item.type) ? 'Sửa và gửi lại' : 'Chọn hình thức giao dịch mới'}
            onPress={() => editListing(item)} />}
      </View>) : <View style={styles.emptyState}>
        <Ionicons name="documents-outline" color={palette.primary} size={30} />
        <Text style={styles.bold}>Bạn chưa đăng tài liệu nào</Text>
        <Button caption="Đăng tài liệu đầu tiên" onPress={startPublish} />
      </View>)}
      {page === 'wallet' && <><WalletCard balance={points.balance} onPublish={startPublish} />
        <Text style={{fontSize:13, fontWeight:'500'}}>Đang tạm giữ · {points.held ?? 0} EduPoints</Text>
        <WalletHistory api={api} initial={points.entries} /></>}
      {page === 'community' && me && <CommunityScreen wide={desktop && width >= 1100} api={api} region={me.region} viewer={me} inbox={openInbox} openProfile={showPeer}
        scrollToTop={(y = 0) => scroll.current?.scrollTo({ y, animated: false })}
        openDoc={id => void run(async () => showListing(await api<Listing>('/documents/' + id)))} />}
      {page === 'profile' && profilePerson && <PublicProfileScreen key={profilePerson.id} person={profilePerson} api={api} onOpen={showListing} />}
      {page === 'inbox' && inbox}
      {page === 'report' && <>{card(doc)}<Field label="Lý do báo cáo" value={reason} change={setReason} /><Field label="Mô tả" value={message} change={setMessage} />{evidence && <Image source={{ uri: evidence }} style={styles.picture} />}<Button caption={evidence ? 'Bỏ ảnh minh chứng' : 'Thêm ảnh minh chứng'} alt onPress={() => void run(async () => setEvidence(evidence ? '' : (await pick()) || ''))} /><Button caption="Gửi báo cáo" onPress={() => void run(async () => { await api('/reports', 'POST', { doc: doc.id, reason, description: message, image: evidence || undefined }); open('reportSent'); })} /></>}
      {page === 'reportSent' && <>
        <View style={styles.hero}><Ionicons name="checkmark-circle-outline" size={48} color={palette.primary} /><Text style={styles.heading}>Đã gửi báo cáo</Text><Text style={styles.body}>EduShare sẽ xem xét nội dung và ảnh minh chứng của bạn.</Text></View>
        <Button caption="Về chi tiết tài liệu" onPress={() => { history.current.pop(); if (!back()) open('detail'); }} />
      </>}
      </View>
      {hasFooter && <WebFooter compact={page === 'deals'} browse={value => { destinations[0].open(); setCategory(value); }}
        community={() => secured('community')} assistant={openAssistant} publish={startPublish}
        wallet={() => openWorkspacePage('wallet')} deals={() => showDeals()}
        library={destinations[1].open} top={() => scroll.current?.scrollTo({y:0})} />}
    </ScrollView>
    {!wideDetail && tradeActions}
    {page === 'profile' && profilePerson && profilePerson.id !== me?.id && !profilePerson.id.startsWith('sample') && <DocumentActions>
      <DocumentAction label={'Nhắn tin riêng cho ' + profilePerson.name} icon="chatbubble-outline"
        onPress={() => {
          if (history.current.at(-1)?.page === 'chat' && peer.id === profilePerson.id) back();
          else startChat(profilePerson);
        }} />
    </DocumentActions>}
    {page === 'dealProgress' && currentDeal && me && <DealProgressActions deal={currentDeal} viewerId={me.id} busy={busy}
      onChat={startChat} onQr={() => open('handoff')} onReview={() => { setRating(0); open('review'); }}
      onAct={action => void act(currentDeal._id, action)} />}
    {page === 'review' && currentDeal && <DocumentActions>
      <DocumentAction label="Gửi đánh giá" icon="send-outline" disabled={busy || !rating || !message.trim() || !!currentDeal.reviewed}
        onPress={() => void run(async () => {
          await api('/reviews', 'POST', { deal: currentDeal._id, rating, text: message.trim() });
          const markReviewed = (rows: Deal[]) => rows.map(deal => deal._id === currentDeal._id ? { ...deal, reviewed: true } : deal);
          setDeals(markReviewed);
          setOlderDeals(markReviewed);
          if (!back()) open('dealProgress');
        })} />
    </DocumentActions>}
    {page === 'appointment' && <AppointmentSubmit ready={!!place.trim() && !!appointment} busy={busy}
      onSubmit={() => void run(async () => {
        if (!place.trim()) throw new Error('Vui lòng nhập điểm hẹn.');
        if (!appointment) throw new Error('Vui lòng chọn ngày và giờ hẹn.');
        if (appointmentTimestamp(appointment) <= Date.now()) throw new Error(pastAppointmentMessage);
        const created = await api<Deal>('/deals', 'POST', { doc: doc.id, location: place.trim(), time: formatAppointment(appointment) });
        setSelectedDeal(created._id);
        setDeals(current => [{ ...created, document: { title: doc.title, cover: doc.cover }, counterparty: doc.owner }, ...current]);
        open('dealProgress');
      })} />}
    {(page === 'edit' || page === 'education') && me && <View style={styles.siteFooter}>
      <View style={styles.siteFooterInner}><ProfileSaveButton busy={busy} onSave={saveProfile} /></View>
    </View>}
    {page === 'mine' && !desktop && <View style={styles.siteFooter}><View style={styles.siteFooterInner}><NewPostButton onPress={startPublish} /></View></View>}
    {page === 'publish' && !(desktop && width >= 1080) && <View style={styles.siteFooter}>
      <View style={styles.siteFooterInner}><PublishPreviewButton onPress={previewDraft} disabled={busy || scanBusy} /></View>
    </View>}
    </>
  );
  return <SafeAreaView style={[styles.shell, desktop && styles.webShell]}>
    {desktop ? <Workspace counts={unread.counts} title={page === 'chat' ? 'Tin nhắn' : heading[page] || 'Trang chủ'} active={active} destinations={destinations} user={me} region={region}
      home={destinations[0].open} changeRegion={() => open('region')} notifications={() => showDeals('notifications')}
      account={() => me ? secured('account') : secured('home')} register={() => open('register')}
      search={page === 'home' ? undefined : { value: q, change: setQ, submit: submitSearch }}>
      {active === 'inbox' ? <View style={styles.webConversation}>
        <ScrollView style={{width:Math.min(340,Math.max(240,width * 0.215)),flexGrow:0,flexShrink:0,borderRightWidth:1,borderColor:palette.line}}
          contentContainerStyle={{padding:14,gap:12}}>
          <Text accessibilityRole="header" style={styles.webTitle}>Tin nhắn</Text>
          {inbox}
        </ScrollView>
        {page === 'chat' ? content : <View style={{flex:1,alignItems:'center',justifyContent:'center',gap:12,padding:18}}>
          <Ionicons name="chatbubbles-outline" size={38} color={palette.ink} />
          <Text style={styles.bold}>{contacts.length ? 'Chọn một cuộc trò chuyện để bắt đầu' : 'Kết nối với người đăng tài liệu'}</Text>
          {!contacts.length && <Button caption="Khám phá tài liệu" onPress={destinations[0].open} />}
          {!!notice && <Text style={styles.notice}>{notice}</Text>}
        </View>}
      </View> : page === 'assistant' ? <View style={styles.webConversation}>{content}</View> : content}
    </Workspace> : content}
    {!desktop && ['home', 'account', 'inbox', 'saved', 'community', 'assistant', 'deals'].includes(page) && <View style={styles.nav}>
      <Nav icon="home" label="Trang chủ" active={page === 'home'} press={destinations[0].open} />
      <Nav icon="people" label="Cộng đồng" active={page === 'community'} press={() => secured('community')} />
      <Nav icon="add" label="Đăng bài" create press={startPublish} />
      <Nav icon="sparkles" label="Trợ lý AI" active={page === 'assistant'} press={openAssistant} />
      <Nav icon="person" label="Cá nhân" active={['account','saved','deals','inbox'].includes(page)} press={() => secured('account')} />
    </View>}
  </SafeAreaView>;

  async function act(id: string, action: string) {
    await run(async () => {
      const result = await api<Deal>('/deals/' + id + '/action', 'POST', { action });
      if (result.status === 'completed') libraryDirty.current = true;
      setDeals(current => current.map(deal => deal._id === id ? { ...deal, ...result } : deal));
    });
  }
}
