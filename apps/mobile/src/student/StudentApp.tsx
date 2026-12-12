import { useEffect,useRef,useState } from 'react';
import {
BackHandler,Image,Linking,Platform,Pressable,ScrollView,Text,useWindowDimensions,View, type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { academicRegions,documentFileTypes,isPublishedListingType,listingCategories,listingCategory,type DiscoveryFilters as DiscoveryOptions,type Listing,type PublishedListingType,type PublicUser } from '../../../../packages/contracts';
import AdminConsole from '../admin/AdminConsole';
import { sample } from '../sample';
import { styles } from './styles';
import { Button,Field,Cover,Nav } from './ui';
import { emptyLibrary,price,searchable,status,type AiTurn,type LibraryData,type Conversation,type Deal,type Message,type ModerationNotice,type Page,type Point,type User } from './models';
import { emptyEducation, type EducationDraft } from './features/academic/EducationFields';
import { AccountScreen, EditProfileScreen, ProfileSaveButton, WalletCard } from './features/account/AccountScreen';
import { RegionScreen } from './features/account/RegionScreen';
import { PublicProfileScreen } from './features/account/PublicProfileScreen';
import { AppointmentForm, AppointmentSubmit } from './features/deals/AppointmentForm';
import { timeNotice, DealProgress, DealProgressActions, DealSummary, DealsScreen, ReviewScreen } from './features/deals/DealsScreen';
import { appointmentTimestamp, formatAppointment, pastAppointmentMessage, type Appointment } from '../../../../packages/contracts/appointment';
import { AuthScreen } from './features/auth/AuthScreen';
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
  const afterLogin = useRef<Page>('home');
  const { token, user: me, restoredUser, api, signIn, signOut, updateUser } = useAuth();
  const previousToken = useRef('');
  const currentToken = useRef(token);
  currentToken.current = token;
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<Listing[]>([]);
  const [newest, setNewest] = useState<Listing[]>([]);
  const [discovery, setDiscovery] = useState<DiscoveryOptions>(initialDiscoveryFilters);
  const [latestOnly, setLatestOnly] = useState(false);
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
  const [pickup, setPickup] = useState('');
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [peer, setPeer] = useState<PublicUser>(sample[0].owner);
  const [contacts, setContacts] = useState<Conversation[]>([]);
  const [chatAttachment, setChatAttachment] = useState<ChatDraftAttachment>();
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
  const [turns, setTurns] = useState<AiTurn[]>([]);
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

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setNotice('');
    try { await task(); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Có lỗi xảy ra.'); }
    finally { setBusy(false); }
  }
  function open(next: Page) {
    if (next === page) return;
    if (next === 'register') setRegistrationStep(1);
    if (next === 'home' || next === 'welcome') history.current = [];
    else history.current.push({ page, listing: page === 'detail' ? doc : undefined,
      person: page === 'profile' ? profilePerson : undefined });
    setNotice(''); setMessage(''); go(next);
  }
  function back() {
    if (page === 'register' && registrationStep === 2) {
      if (!busy) { setNotice(''); setRegistrationStep(1); }
      return true;
    }
    const previous = history.current.pop();
    if (!previous) return false;
    if (previous.listing) setDoc(previous.listing);
    if (previous.person) setProfilePerson(previous.person);
    setNotice(''); setMessage(''); go(previous.page);
    return true;
  }
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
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
        setTurns(current => [...current, { question: input, ...reply }]);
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
    setTurns([]); setAssistantPending(''); setAssistantBalance(undefined); setQuestion(''); setDeals([]); setOlderDeals([]); setEndHistory(false); setSelectedDeal(''); setList([]); setContacts([]); setContactQuery(''); setDealFilter(''); setMessages([]);
    setMessage(''); setChatAttachment(undefined); setChatDocument(null); setProfilePerson(undefined); setPoints({ balance: 0, entries: [] }); publishDraft.reset(); setPublishChecked(false); setEditing('');
    setProfileName(''); setAvatar(''); setEducation(emptyEducation); setEvidence(''); setReason(''); setRating(0); setPlace(''); setPickup(''); setAppointment(null);
    activeChat.current = ''; libraryDirty.current = false; setLibrary(emptyLibrary); setLibraryFilter(''); setLibraryQuery(''); setModerationNotices([]);
    afterLogin.current = 'home'; history.current = []; go(desktop ? 'home' : 'welcome');
  }, [token, desktop]);
  useEffect(() => {
    if (page !== 'home' || me?.role === 'admin') return;
    let alive = true;
    setCatalogState('loading');
    const requestedSort = latestOnly ? 'recent' : discovery.sort;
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
    const showNewest = !keyword && !filter && !category && !discovery.schoolRegion && !latestOnly;
    const timeout = setTimeout(() => {
      const results = api<Listing[]>('/documents?' + params.toString());
      const mostRecent = new URLSearchParams(params);
      mostRecent.set('sort', 'recent');
      const recentResults = !showNewest ? Promise.resolve([]) : requestedSort === 'recent' ? results :
        api<Listing[]>('/documents?' + mostRecent.toString());
      void Promise.all([results, recentResults]).then(([rows, recent]) => {
        if (alive) { setItems(rows); setNewest(recent.slice(0, 8)); setCatalogState('ready'); }
      }).catch(() => { if (alive) { setItems([]); setNewest([]); setCatalogState('error'); } });
    }, keyword ? 230 : 0);
    return () => { alive = false; clearTimeout(timeout); };
  }, [page, region, scope, filter, category, catalogRefresh, me?.role, me?.schoolId, api, q, discovery, latestOnly]);
  useEffect(() => {
    if (page !== 'detail' || doc.status !== 'approved' || doc.type === 'digital' || doc.fulfilled || doc.id.startsWith('sample')) return;
    let active = true;
    void api<Listing>('/documents/' + encodeURIComponent(doc.id)).then(latest => {
      if (active) setDoc(current => current.id === latest.id ? latest : current);
    }).catch(() => {});
    return () => { active = false; };
  }, [api, page, doc.id, doc.type, doc.status, doc.fulfilled]);
  useEffect(() => {
    if (!token || page !== 'chat') return;
    let alive = true;
    const refresh = () => void api<Message[]>('/chat/' + peer.id).then(rows => { if (alive) setMessages(rows); }).catch(() => {});
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => { alive = false; clearInterval(interval); };
  }, [token, page, peer.id]);
  const authenticate = () => run(async () => {
    if (page === 'register' && password !== confirmation) throw new Error('Mật khẩu xác nhận chưa khớp.');
    if (page === 'register' && !registration.schoolId) throw new Error('Vui lòng chọn khu vực và trường.');
    const response = page === 'register'
      ? await signIn('register', { name, email, password, ...registration })
      : await signIn('login', { email, password });
    setRegistration(emptyEducation); setRegion(response.user.region); setDiscovery(initialDiscoveryFilters); setPassword(''); setConfirmation('');
    const destination = afterLogin.current;
    afterLogin.current = 'home'; history.current = destination === 'home' ? [] : [{ page: 'home' }];
    setNotice(''); go('home');
    if (response.user.role === 'student' && destination !== 'home') {
      await loadWorkspaceData(destination, response.token);
      go(destination);
    }
  });
  async function pick(camera = false): Promise<string | undefined> {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Hãy cấp quyền camera để chụp bìa sách.');
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], base64: true, quality: 0.45 };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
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
      if (Platform.OS === 'web') {
        const data = await api<LibraryData>('/documents/library', 'GET', undefined, session);
        libraryDirty.current = false;
        setLibrary(data);
        setList(data.rows.filter(row => data.saved.includes(row.id)));
      } else setList(await api<Listing[]>('/documents/saved', 'GET', undefined, session));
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
    void run(async () => { await loadWorkspaceData(destination); open(destination); });
  }
  function openInbox() {
    openWorkspacePage('inbox');
  }
  function openDeal(id: string) { setSelectedDeal(id); open('dealProgress'); }
  function showDeals(destination: 'deals' | 'notifications' = 'deals') { openWorkspacePage(destination); }
  function startPublish() {
    if (page !== 'publish' && page !== 'preview') {
      publishDraft.reset(); setPublishChecked(false); setEditing(''); setChangingLegacyMode(false); setType('digital');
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
    if (activeChat.current !== recipient) return;
    setMessage(current => current.trim() === draft ? '' : current);
    setChatAttachment(current => current === chatAttachment ? undefined : current);
    setMessages(rows => rows.some(row => row._id === sent._id) ? rows : [...rows, sent]);
  }
  useRealtime(token, event => {
    if (event === 'chat:changed') {
      const recipient = peer.id;
      if (page === 'chat') void api<Message[]>('/chat/' + recipient).then(rows => {
        if (currentToken.current === token && activeChat.current === recipient) setMessages(rows);
      }).catch(() => {});
      if (page === 'inbox' || page === 'chat') void api<Conversation[]>('/chat').then(rows => {
        if (currentToken.current === token) setContacts(rows);
      }).catch(() => {});
    } else void api<Deal[]>('/deals').then(rows => {
      if (currentToken.current === token) setDeals(rows);
    }).catch(() => {});
  });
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
    setDoc(listing); setPlace(''); setPickup(''); setAppointment(null); secured('appointment');
  }
  function saveListing(listing: Listing) {
    if (!me) { secured(page === 'home' ? 'home' : 'detail'); return; }
    void run(async () => {
      const { saved } = await api<{ saved: boolean }>('/documents/' + listing.id + '/save', 'POST', { saved: !me.saved.includes(listing.id) });
      libraryDirty.current = true;
      updateUser({ ...me, saved: saved ? [...me.saved, listing.id] : me.saved.filter(id => id !== listing.id) });
    });
  }
  function reportListing() { setReason(''); setEvidence(''); secured('report'); }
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
  function clearCatalog() { setQ(''); setFilter(''); setCategory(''); setDiscovery(initialDiscoveryFilters); setLatestOnly(false); }
  function submitSearch() {
    setFilter(''); setCategory(''); setDiscovery(initialDiscoveryFilters); setLatestOnly(false);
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
    activeChat.current = user.id; setPeer(user); setChatDocument(listing); setMessages([]); setMessage(''); setChatAttachment(undefined); secured('chat');
  }
  useEffect(() => {
    if (!token || page !== 'chat') return;
    let alive = true;
    void api<Conversation[]>('/chat').then(rows => { if (alive) setContacts(rows); }).catch(() => {});
    void api<Deal[]>('/deals').then(rows => { if (alive) setDeals(rows); }).catch(() => {});
    return () => { alive = false; };
  }, [token, page, api]);
  useEffect(() => {
    if (!token || Platform.OS !== 'web' || page !== 'saved' || !libraryDirty.current) return;
    let alive = true;
    void api<LibraryData>('/documents/library').then(data => {
      if (!alive) return;
      libraryDirty.current = false;
      setLibrary(data);
      setList(data.rows.filter(row => data.saved.includes(row.id)));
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
      open('publish');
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
    publishDraft.reset(); setPublishChecked(false); setEditing(''); open('posted');
  });
  function card(value: Listing, press?: () => void) {
    return <Pressable key={value.id} style={styles.card} onPress={press || (() => showListing(value))}>
      <Cover doc={value} /><View style={styles.flex}><Text style={styles.bold}>{value.title}</Text><Text style={styles.small}>{value.owner?.name}</Text><Text style={styles.small}>{value.owner?.school}</Text><Text style={styles.price}>{price(withAvailability(value))}</Text></View>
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
      if (!desktop || !back()) open('welcome');
    };
    return <AuthScreen page={page} desktop={desktop} open={open} step={registrationStep} leaveAuth={leaveAuth}
      nextStep={() => { setNotice(''); setRegistrationStep(2); }}
      name={name} setName={setName} email={email} setEmail={setEmail} password={password} setPassword={setPassword}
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
  const heading: Partial<Record<Page, string>> = { login: 'Đăng nhập', register: 'Đăng ký', detail: 'Chi tiết tài liệu', publish: 'Đăng tài liệu mới', preview: 'Xem trước bài đăng', posted: 'Đã gửi duyệt', account: 'Cá nhân & Ví điểm', saved: 'Tài liệu đã lưu', mine: 'Bài đăng của tôi', deals: 'Lịch sử giao dịch', appointment: 'Đặt lịch nhận', wallet: 'Ví điểm', inbox: 'Tin nhắn', chat: peer.name, profile: 'Hồ sơ Uy tín & Đánh giá', assistant: 'Trợ lý EduShare AI', report: 'Báo cáo tài liệu', edit: 'Chỉnh sửa hồ sơ', education: 'Khu vực, Trường & Ngành', review: 'Đánh giá giao dịch', region: 'Khu vực giao dịch', notifications: 'Thông báo', dealProgress: 'Tiến trình giao dịch', handoff: 'Mã QR giao nhận', reportSent: 'Đã gửi báo cáo', community: 'Cộng đồng' };
  const destinations: Destination[] = [
    { key: 'home', label: 'Trang chủ', icon: 'home-outline', open: () => { clearCatalog(); open('home'); scroll.current?.scrollTo({ y: 0 }); } },
    { key: 'saved', label: 'Thư viện', icon: 'bookmark-outline', open: () => { setLibraryFilter(''); setLibraryQuery(''); openWorkspacePage('saved'); } },
    { key: 'publish', label: 'Đăng tài liệu', icon: 'add-circle-outline', open: startPublish },
    { key: 'inbox', label: 'Tin nhắn', icon: 'chatbubble-outline', open: () => openWorkspacePage('inbox') },
    { key: 'community', label: 'Cộng đồng', icon: 'people-outline', open: () => secured('community') },
    { key: 'assistant', label: 'Trợ lý AI', icon: 'sparkles-outline', open: openAssistant },
    { key: 'account', label: 'Cá nhân', icon: 'person-outline', open: () => secured('account') },
  ];
  const active = ['preview', 'posted'].includes(page) ? 'publish' : ['edit', 'education', 'mine', 'wallet'].includes(page) ? 'account' :
    page === 'chat' ? 'inbox' : ['appointment', 'dealProgress', 'handoff', 'review'].includes(page) ? 'deals' : page;
  const isWidePage = ['home', 'saved'].includes(page);
  const sitePage = ['deals', 'region', 'inbox', 'community', 'account', 'edit', 'education', 'publish', 'wallet', 'detail', 'appointment', 'dealProgress', 'handoff', 'review', 'profile'].includes(page);
  const dealHeading = page === 'dealProgress' || page === 'handoff' || page === 'review';
  const compactHeading = dealHeading || page === 'profile';
  const largeHeading = ['deals', 'region', 'inbox', 'edit', 'education'].includes(page);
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
  const visibleContacts = desktop ? contacts.filter(user => searchable(user.name).includes(searchable(contactQuery.trim()))) : contacts;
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

  const content = (
    page === 'chat' ? <ChatScreen key={peer.id} peer={peer} listing={chatListing} onOpen={showListing} deal={relatedDeal}
      onDeal={openDeal} canBook={!!bookable} onBook={() => { if (chatListing) bookListing(chatListing); }}
      onBack={goBack} onProfile={() => showPeer(peer)} messages={messages} viewerId={me?.id}
      message={message} setMessage={setMessage} attachment={chatAttachment} setAttachment={setChatAttachment} token={token}
      busy={busy} notice={notice} onSend={() => void run(sendMessage)} /> :
    page === 'assistant' ? <StudyAssistant question={question} change={setQuestion} turns={turns}
      busy={busy} pending={assistantPending} notice={notice} balance={assistantBalance ?? me?.points}
      submit={askAssistant} onBack={goBack} onWallet={() => openWorkspacePage('wallet')}
      onSource={id => void run(async () => showListing(await api<Listing>('/documents/' + encodeURIComponent(id))))} /> :
    page === 'detail' && digital ? <>
      <DocumentHeader doc={doc} onReport={doc.status === 'approved' ? reportListing : undefined} saved={!!me?.saved.includes(doc.id)} onBack={goBack} onSave={() => saveListing(doc)} busy={busy} />
      {!!notice && <View style={styles.siteFooterInner}>
        <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>
      </View>}
      <StudyScreen key={doc.id} doc={doc} api={api} signedIn={!!me} onSignIn={() => secured('detail')} onProfile={showPeer}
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
    {page === 'detail' && <DocumentHeader doc={doc} saved={!!me?.saved.includes(doc.id)} onBack={goBack} onSave={() => saveListing(doc)} busy={busy} />}
    {compactHeading && <View style={[styles.siteFooterInner, styles.siteHeading]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={styles.siteBack}>
        <Ionicons name="arrow-back" size={18} color="#0F3D2E" />
      </Pressable>
      <Text accessibilityRole="header" style={styles.siteTitle}>{heading[page]}</Text>
      <View style={styles.siteBackSpacer} />
    </View>}
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" style={styles.webScroll}
      contentContainerStyle={[styles.content, desktop && (isWidePage ? styles.webWide : styles.webPage), sitePage && styles.sitePage]}>
      {largeHeading && <View style={styles.pageHeading}>
        <View style={styles.siteHeading}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={styles.pageHeadingButton}>
            <Ionicons name="arrow-back" size={18} color="#0F3D2E" />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cài đặt tài khoản" onPress={() => secured('account')} style={styles.pageHeadingButton}>
            <Ionicons name="settings-outline" size={17} color="#0F3D2E" />
          </Pressable>
        </View>
        <Text accessibilityRole="header" aria-level={1} style={styles.pageHeadingTitle}>{heading[page]}</Text>
      </View>}
      {heading[page] && !ownHeading && (desktop ? <View style={styles.webHeading}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => { if (!back()) open('home'); }} style={styles.webBack}><Ionicons name="arrow-back" size={19} color={palette.navy} /></Pressable>
        <Text accessibilityRole="header" aria-level={1} style={styles.webTitle}>{heading[page]}</Text>
      </View> : <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={goBack} style={styles.row}><Ionicons name="arrow-back" size={22} /><Text style={styles.heading}>{heading[page]}</Text></Pressable>)}
      {!!notice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      {busy && <Text aria-live="polite" style={styles.small}>Đang xử lý…</Text>}
      {page === 'home' && <DiscoveryHome viewerId={me?.id} api={api} width={width} desktop={desktop} q={q} setQ={setQ} filter={filter} scope={scope} category={category}
        discovery={discovery} onDiscovery={value => { setDiscovery(value); if (value.schoolRegion) setRegion(value.schoolRegion); setLatestOnly(false); }}
        onSort={sort => setDiscovery(current => ({ ...current, sort }))}
        latestOnly={latestOnly} onLatest={() => setLatestOnly(value => !value)}
        onScope={setScope} onFilter={value => { setFilter(value); setLatestOnly(false); }}
        onCategory={value => { setCategory(value); setLatestOnly(false); }}
        onClear={clearCatalog} catalogState={catalogState} matches={matches} newest={newest.filter(available)}
        region={region} school={me?.region === region ? me.schoolId === 'vku' ? 'ĐH VKU' : me.school : undefined} viewerRegion={me?.region || region}
        saved={me?.saved ?? []} onSave={saveListing}
        onNotifications={() => showDeals('notifications')} onRegion={() => open('region')}
        onRetry={() => setCatalogRefresh(n => n + 1)} onOpen={showListing} />}
      {page === 'region' && <RegionScreen profileRegion={me?.region} selected={region} query={regionQuery}
        setQuery={setRegionQuery} choose={value => { chooseCatalogRegion(value); setRegionQuery(''); open('home'); }} />}
      {page === 'notifications' && moderationNotices.map(entry => <View key={entry.id} style={styles.panel}>
        <Text style={styles.bold}>{status[entry.action] || entry.action}</Text><Text>{entry.title}</Text>
        {!!entry.note && <Text style={styles.body}>{entry.note}</Text>}
        <Text style={styles.small}>{new Date(entry.createdAt).toLocaleString('vi-VN')}</Text>
      </View>)}
      {page === 'notifications' && (deals.length ? deals.map(deal => <Pressable accessibilityRole="button" key={deal._id} style={styles.panel} onPress={() => { setSelectedDeal(deal._id); open('dealProgress'); }}>
        <Text style={styles.bold}>{deal.cancellationReason || timeNotice(deal) || status[deal.status]}</Text><Text>{deal.document?.title || 'Tài liệu'}</Text><Text style={styles.small}>{deal.counterparty?.name} · {deal.time}</Text>
      </Pressable>) : !moderationNotices.length && <Text>Chưa có thông báo.</Text>)}
      {page === 'detail' && <DocumentScreen doc={detailDocument} api={api} viewerRegion={viewerRegion} onReport={reportListing} onProfile={showPeer} />}
      {page === 'appointment' && <AppointmentForm doc={doc} api={api} place={place} pickup={pickup} appointment={appointment}
        onPlace={(value, pickupId) => { setPlace(value); setPickup(pickupId || ''); setNotice(''); }}
        onTime={value => { setAppointment(value); setNotice(''); }} />}
      {page === 'deals' && <>
        <DealsScreen dealFilter={dealFilter} setDealFilter={setDealFilter}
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
        onProfile={showPeer} onCancel={() => void act(currentDeal._id, 'cancel')} onHistory={() => showDeals()} />}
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
      {(page === 'publish' || page === 'preview' || page === 'posted') && <PublishScreen page={page} region={me?.region || region} school={me?.school} form={form} aiFields={aiFields} errors={publishChecked ? validateDraft() : {}}
        type={type} changingLegacyMode={changingLegacyMode} chooseType={chooseType} formField={formField} onCover={() => publishDraft.chooseCover(type)}
        onCamera={Platform.OS !== 'web' ? () => publishDraft.chooseCover(type, true) : undefined}
        onReadCover={() => publishDraft.rescan(type)} onPickFile={pickDocument}
        scanBusy={scanBusy} scanning={publishDraft.phase === 'scanning'} scanError={publishDraft.phase === 'error'} scanFeedback={publishDraft.feedback}
        onBack={goBack} onSubmit={() => void submit()} onEdit={() => open('publish')} onMine={() => loadList('/documents/mine', 'mine')} />}
      {page === 'account' && me && <AccountScreen api={api} me={me} onEdit={() => openProfileEditor('edit')}
        onEducation={() => openProfileEditor('education')} onSaved={() => { setLibraryFilter('saved'); openWorkspacePage('saved'); }}
        onMine={() => loadList('/documents/mine', 'mine')} onDeals={() => showDeals()} onWallet={() => openWorkspacePage('wallet')}
        onLogout={logout} onPublish={startPublish} onInbox={openInbox} onReputation={() => showPeer(me)} />}
      {(page === 'edit' || page === 'education') && me && <EditProfileScreen me={me} avatar={avatar} name={profileName}
        setName={setProfileName} educationOnly={page === 'education'} education={education} setEducation={setEducation}
        onPickAvatar={() => void run(async () => { const value = await pick(); if (value) setAvatar(value); })} />}
      {page === 'saved' && (desktop ? <StudentLibrary data={library} selected={libraryFilter} choose={setLibraryFilter} query={libraryQuery}
        change={setLibraryQuery} onOpen={showListing} onBrowse={() => open('home')} width={width} /> :
        list.length ? list.map(item => card(item)) : <Text>Chưa có tài liệu đã lưu.</Text>)}
      {page === 'mine' && (list.length ? list.map(item => <View key={item.id} style={styles.panel}>
        {card(item)}{!withAvailability(item).fulfilled && <Text>{status[item.status]}</Text>}{!!item.feedback && <Text style={styles.small}>{item.feedback}</Text>}
        {!withAvailability(item).fulfilled && (item.status === 'revision' ||
          (!isPublishedListingType(item.type) && ['approved', 'pending'].includes(item.status))) &&
          <Button caption={isPublishedListingType(item.type) ? 'Sửa và gửi lại' : 'Chọn hình thức giao dịch mới'}
            onPress={() => editListing(item)} />}
      </View>) : <Text>Chưa có bài đăng.</Text>)}
      {page === 'wallet' && <><WalletCard balance={points.balance} onPublish={startPublish} />
        <Text style={styles.bold}>Đang tạm giữ · {points.held ?? 0} EduPoints</Text>
        {points.entries.map(p => <View key={p._id} style={styles.panel}><Text style={styles.bold}>{p.amount > 0 ? '+' : ''}{p.amount} điểm</Text><Text>{p.reason}</Text></View>)}</>}
      {page === 'community' && me && <CommunityScreen api={api} region={me.region} viewer={me} inbox={openInbox} openProfile={showPeer}
        scrollToTop={() => scroll.current?.scrollTo({ y: 0, animated: false })}
        openDoc={id => void run(async () => showListing(await api<Listing>('/documents/' + id)))} />}
      {page === 'profile' && profilePerson && <PublicProfileScreen key={profilePerson.id} person={profilePerson} api={api} onOpen={showListing} />}
      {page === 'inbox' && <InboxScreen desktop={desktop} contactQuery={contactQuery} setContactQuery={setContactQuery}
        contacts={visibleContacts} startChat={startChat} viewerId={me?.id} />}
      {page === 'report' && <>{card(doc)}<Field label="Lý do báo cáo" value={reason} change={setReason} /><Field label="Mô tả" value={message} change={setMessage} />{evidence && <Image source={{ uri: evidence }} style={styles.picture} />}<Button caption={evidence ? 'Bỏ ảnh minh chứng' : 'Thêm ảnh minh chứng'} alt onPress={() => void run(async () => setEvidence(evidence ? '' : (await pick()) || ''))} /><Button caption="Gửi báo cáo" onPress={() => void run(async () => { await api('/reports', 'POST', { doc: doc.id, reason, description: message, image: evidence || undefined }); open('reportSent'); })} /></>}
      {page === 'reportSent' && <>
        <View style={styles.hero}><Ionicons name="checkmark-circle-outline" size={48} color="#287248" /><Text style={styles.heading}>Đã gửi báo cáo</Text><Text style={styles.body}>EduShare sẽ xem xét nội dung và ảnh minh chứng của bạn.</Text></View>
        <Button caption="Về chi tiết tài liệu" onPress={() => { history.current.pop(); if (!back()) open('detail'); }} />
      </>}
    </ScrollView>
    {page === 'detail' && (doc.type === 'sale' || doc.type === 'points') && doc.owner && doc.owner.id !== me?.id && doc.status === 'approved' && <DocumentActions>
      <DocumentAction label="Chat riêng 1-1" icon="chatbubble-outline" outline onPress={() => startChat(doc.owner, doc)} />
      <DocumentAction label={detailDocument.fulfilled ? 'Đã giao nhận' : detailDocument.reservation ? price(detailDocument) : outsideRegion ? 'Đặt hẹn chỉ trong nội vùng' :
        doc.type === 'sale' ? 'Đặt mua & giao nhận' : 'Dùng EduPoints & hẹn nhận'}
        wide icon="calendar-outline" onPress={() => bookListing()} disabled={!!detailDocument.fulfilled || !!detailDocument.reservation || outsideRegion || busy} />
    </DocumentActions>}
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
        const created = await api<Deal>('/deals', 'POST', { doc: doc.id, location: place.trim(), pickup: pickup || undefined, time: formatAppointment(appointment) });
        setSelectedDeal(created._id);
        setDeals(current => [{ ...created, document: { title: doc.title, cover: doc.cover }, counterparty: doc.owner }, ...current]);
        open('dealProgress');
      })} />}
    {(page === 'edit' || page === 'education') && me && <View style={styles.siteFooter}>
      <View style={styles.siteFooterInner}><ProfileSaveButton busy={busy} onSave={saveProfile} /></View>
    </View>}
    {page === 'publish' && <View style={styles.siteFooter}>
      <View style={styles.siteFooterInner}><PublishPreviewButton onPress={previewDraft} disabled={busy || scanBusy} /></View>
    </View>}
    </>
  );
  return <SafeAreaView style={[styles.shell, desktop && styles.webShell]}>
    {desktop ? <Workspace title={heading[page] || 'Trang chủ'} active={active} destinations={destinations} user={me} region={region}
      home={destinations[0].open} changeRegion={() => open('region')} notifications={() => showDeals('notifications')}
      account={() => secured('account')} register={() => open('register')}
      search={page === 'home' ? undefined : { value: q, change: setQ, submit: submitSearch }}>{content}</Workspace> : content}
    {!desktop && ['home', 'account', 'inbox', 'saved', 'community', 'assistant', 'deals'].includes(page) && <View style={styles.nav}>
      <Nav icon="home-outline" label="Trang chủ" active={page === 'home'} press={() => { clearCatalog(); open('home'); }} />
      <Nav icon="people-outline" label="Cộng đồng" active={page === 'community'} press={() => secured('community')} />
      <Nav icon="add" label="Đăng tài liệu" create press={startPublish} />
      <Nav icon="sparkles-outline" label="Trợ lý AI" active={page === 'assistant'} press={openAssistant} />
      <Nav icon="person-outline" label="Cá nhân" active={page === 'account' || page === 'saved'} press={() => secured('account')} />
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
