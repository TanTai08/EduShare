// Điều phối các màn hình, bộ lọc và dữ liệu trang quản trị.
import { ScreeningStats } from './ScreeningStats';
import { ListScroll, useFeed } from './InfiniteList';
import {type Period,periodQuery,timeLabel} from './dateSelection';
import { AdminFilters, scopeQuery, type Scope, type FilterSchool } from './AdminFilters';
import { Operations } from './Operations';
import { Screening, PolicyScreen } from './Screening';
import { useEffect,useRef,useState } from 'react';
import { ActivityIndicator,BackHandler,Image,Linking,Modal,Platform,Pressable,ScrollView,View,useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { Text } from '../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type AccountDetail,type Api,type Member,type Overview,type Page,type Post,type Report,type Stats,dateTime,labels,number,price } from './models';
import { SchoolStats } from "./SchoolStats";
import { Choices,Action,Avatar,Icon,Panel,Search,colors,s } from './ui';

import { layout } from './layout';
import { MobileAdminNav } from './MobileAdminNav';
import { desktopNav,headings,type ViewName,type Confirm } from './navigation';
import { useData,useDebounced } from './data';
import { exportCsv,exportList } from './exportCsv';
import { renderResult,reportLabel } from './screenParts';
import { OverviewScreen } from './OverviewScreen';
import { ModerationScreen,PostDetail } from './ModerationScreen';
import { UsersScreen,UserDetail,PublicProfile,type PublicMember } from './UsersScreen';
import { ReportsScreen,ReportDetail } from './ReportsScreen';
import { SystemSettings } from './SystemSettings';
import { StatsScreen } from './StatsScreen';


const scanningPost = (post: Post) => post.job?.state === 'queued' || post.job?.state === 'running';

export default function AdminConsole({ api, endpoint, me, logout, logoutBusy, logoutError }: {
  api: Api; endpoint: string; me: { name: string; avatar?: string; email?:string }; logout: () => void; logoutBusy: boolean; logoutError: string;
}) {
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 900;
  const columns = desktop && width >= 1200;
  const [schoolId,setSchoolId] = useState('');
  const [statsTab,setStatsTab] = useState('schools');
  const top = () => scroll.current?.scrollTo({y:0,animated:false});
  const [tab, setTab] = useState<ViewName>('overview');
  const [version, reload] = useState(0);
  const listeners = useRef(new Set<() => void>()).current;
  const [query, setQuery] = useState('');
  const [globalQuery, setGlobalQuery] = useState('');
  const [postStatus, setPostStatus] = useState('pending');
  const [userStatus, setUserStatus] = useState('');
  const [reportStatus, setReportStatus] = useState('pending');
  const [postType, setPostType] = useState('');
  const [category, setCategory] = useState('');
  const [role, setRole] = useState('');
  const [priority, setPriority] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [ascending, setAscending] = useState(false);
  const [postId, setPostId] = useState('');
  const [userId, setUserId] = useState('');
  const [reportId, setReportId] = useState('');
  const [statsPeriod,setStatsPeriod]=useState<Period>({period:'7'});
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [confirmation, setConfirmation] = useState<Confirm>();
  const [photo, setPhoto] = useState('');
  const [pdfPreview, setPdfPreview] = useState<{ id: string; url: string }>();
  const [profileId, setProfileId] = useState('');
  const detailOffset = useRef(0);
  const [returnReportId, setReturnReportId] = useState('');
  const scroll = useRef<ScrollViewInstance>(null);
  const debounced = useDebounced(query);
  const schoolScroll = useRef({ y:0, restore:false, height:0 });
  const directoryOpen = tab==='stats' && statsTab==='schools' && !schoolId;
  const [schoolLimit,setSchoolLimit] = useState(24);
  function resetSchools(){
    schoolScroll.current={y:0,restore:false,height:0};
    setSchoolLimit(24);
  }
  function selectSchool(id:string){
    setSchoolId(id);
    schoolScroll.current.restore=true;
    if(id) top();
  }
  useEffect(()=>{
    if(!directoryOpen || !schoolScroll.current.restore) return;
    const frame=requestAnimationFrame(()=>{
      scroll.current?.scrollTo({y:schoolScroll.current.y,animated:false});
      schoolScroll.current.restore=false;
    });
    return ()=>cancelAnimationFrame(frame);
  },[directoryOpen]);
  function loadMoreSchools(height:number, bottom:number){
    if(height-bottom>320 || schoolScroll.current.height===height) return;
    schoolScroll.current.height=height;
    setSchoolLimit(n=>n+24);
  }

  function go(next: ViewName, search = '') {
    resetSchools(); setSchoolId(''); setStatsTab('schools'); setProfileId(''); setTab(next); setQuery(search); setAscending(false); setShowFilters(false);
    setPostStatus(search ? '' : 'pending'); setUserStatus(''); setReportStatus('pending');
    setPostType(''); setCategory(''); setRole(''); setPriority('');
    setPostId(''); setReportId(''); setReturnReportId(''); setUserId(''); setNotice(''); setNote(''); setChecked([]); setSelected([]);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function openPost(id: string, sourceReport = '') {
    setPostId(id); setPdfPreview(undefined); setReturnReportId(sourceReport); setChecked([]); setNote(''); setNotice('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function backPost() {
    scroll.current?.scrollTo({ y: 0, animated: false });
    update(); setPostId(''); setNote(''); setNotice('');
    if (returnReportId) {
      setTab('reports'); setReportId(returnReportId); setReturnReportId('');
    }
  }
  const update = () => reload(value => value + 1);
  async function perform(task: () => Promise<void>, success = '') {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true); setNotice('');
    try { await task(); setNotice(success); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Thao tác chưa hoàn tất.'); }
    finally { inFlight.current = false; setBusy(false); }
  }
  function applyFilter(set: (key: string) => void, key: string) {
    set(key); setSelected([]); setReportId(''); setUserId(''); setNote('');
  }
  function resetList() {
    setSelected([]); setReportId(''); setUserId(''); setNote('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function search(value: string) {
    setQuery(value); setSelected([]); setUserId(''); setReportId(''); setNote('');
  }
  function toggle(list: string[], key: string, set: (list: string[]) => void) {
    set(list.includes(key) ? list.filter(entry => entry !== key) : [...list, key]);
  }
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const event = BackHandler.addEventListener('hardwareBackPress', () => {
      if (profileId) { setProfileId(''); return true; }
      if (postId) { backPost(); return true; }
      if (userId || reportId) { setUserId(''); setReportId(''); setNote(''); top(); return true; }
      if (schoolId) { selectSchool(''); return true; }
      if (tab !== 'overview') { go('overview'); return true; }
      return false;
    });
    return () => event.remove();
  }, [tab, postId, userId, reportId, returnReportId, profileId, schoolId]);

  const [filters,setFilters] = useState<Scope>({});
  const filterable = ['overview','posts','users','screen','reports'].includes(tab);
  const visibleFilters = desktop && tab === 'users' ? filters : { ...filters, major: '' };
  const scope = filterable ? scopeQuery(visibleFilters) : '';
  const activePeriod = !!(filters.period || filters.from);
  const options = useData<FilterSchool[]>(api,filterable?'/admin/filter-options':'',version);
  const summary = useData<Overview>(api, '/admin/overview'+(tab==='overview'&&!scope?'?trend=1':''), version);
  const scoped = useData<Overview>(api, scope && tab!=='screen' ? '/admin/overview?'+scope+(tab==='overview'?'&trend=1':'') : '',version);
  const overview = scope ? scoped.data : summary.data;
  const scopeLabel = [filters.school ? options.data?.find(r=>r.id===filters.school)?.name : filters.region || 'Toàn quốc',
    timeLabel(filters)].filter(Boolean).join(' · ');
  const controls = <AdminFilters tab={tab} desktop={desktop} options={options} retry={update}
    extra={{role,category,postType,ascending}} categories={overview?.categories || summary.data?.categories || []}
    applyExtra={v=>{setRole(v.role);setCategory(v.category);setPostType(v.postType);setAscending(v.ascending)}}
    value={visibleFilters} change={next=>{
      setFilters(next);setSelected([]);setReportId('');setNote('');setNotice('');
    }}/>;

  const stateQuery = (status: string, extra: Record<string, string> = {}) => {
    return Object.entries({ q: debounced, order: ascending ? 'old' : 'new', status, ...extra })
      .filter(([, value]) => value).map(([key, value]) => key + '=' + encodeURIComponent(value)).join('&');
  };
  const suffix=scope?'&'+scope:'';
  const postsQuery = stateQuery(postStatus, { type: postType, category })+suffix;
  const usersQuery = stateQuery(userStatus, { role })+suffix;
  const reportsQuery = stateQuery(reportStatus, { priority })+suffix;
  const listLimit = '&limit=16';

  const posts = useFeed<Page<Post>>(api, tab === 'posts' && !postId ? '/admin/posts?' + postsQuery + listLimit + (desktop?'':'&cards=1') : '', version);
  const users = useFeed<Page<Member>>(api, tab === 'users' ? '/admin/users?' + usersQuery + listLimit : '', version);
  const reports = useFeed<Page<Report>>(api, tab === 'reports' ? '/admin/reports?' + reportsQuery + listLimit : '', version);
  const recent = useData<Page<Post>>(api, tab === 'overview' ? '/admin/posts?status=pending&limit=3'+suffix+(desktop?'':'&cards=1') : '', version);
  const post = useData<Post>(api, postId ? '/admin/posts/' + postId : '', version, scanningPost);
  const account = useData<AccountDetail>(api, userId ? '/admin/users/' + userId : '', version);
  const report = useData<Report>(api, reportId ? '/admin/reports/' + reportId : '', version);
  const stats = useData<Stats>(api, ((!scope && ['reports', 'posts'].includes(tab)) || (tab==='stats' && statsTab==='activity')) ? '/admin/stats?' + (tab === 'stats' ? periodQuery(statsPeriod) : 'days=7') : '', version);
  const profile = useData<PublicMember>(api, profileId ? '/users/' + profileId : '', version);

  function decidePost(item: Post, decision: string, verifiedContentPages?: number) {
    void perform(async () => {
      await api('/admin/posts/' + item.id + '/decision', 'POST', { decision, feedback: note, verifiedContentPages });
      setNote(''); setChecked([]); update();
    }, labels[decision] + ' bài đăng.');
  }
  function previewPdf(item: Post, inline = false) {
    if (inFlight.current) return;
    const wordFile = item.fileFormat === 'doc' || item.fileFormat === 'docx';
    const popup = Platform.OS === 'web' && !inline && !wordFile ? window.open('about:blank', '_blank') : null;
    if (popup) popup.opener = null;
    void perform(async () => {
      try {
        const target = await api<{ url?: string; path?: string }>('/admin/posts/' + item.id + '/preview', 'POST');
        const url = target.url || endpoint + target.path;
        if (Platform.OS === 'web' && wordFile) {
          const link = document.createElement('a');
          link.href = url;
          link.download = item.fileName || '';
          link.click();
        } else if (inline) setPdfPreview({ id: item.id, url });
        else if (popup) popup.location.replace(url);
        else await Linking.openURL(url);
      } catch (error) { popup?.close(); throw error; }
    });
  }
  function postsExport() {
    void perform(() => exportList<Post>(api, '/admin/posts', postsQuery, 'edushare-bai-dang.csv',
      ['Mã', 'Tiêu đề', 'Người đăng', 'Danh mục', 'Hình thức', 'Trạng thái', 'Ngày gửi'],
      item => [item.id, item.title, item.owner?.name || '', item.category, price(item), labels[item.status], dateTime(item.submittedAt || item.createdAt)]));
  }
  function reportsExport() {
    void perform(() => exportList<Report>(api, '/admin/reports', reportsQuery, 'edushare-bao-cao.csv',
      ['Mã', 'Tài liệu', 'Lý do', 'Mức ưu tiên', 'Trạng thái', 'Ngày gửi'],
      item => [item.id, item.title, item.reason, labels[item.priority], labels[reportLabel(item.status)], dateTime(item.createdAt)]));
  }
  function statsExport(data: Stats) {
    void perform(() => exportCsv('edushare-thong-ke.csv', [
      ['Chỉ số', 'Trong kỳ', 'Kỳ trước'],
      ['Thành viên mới', data.members.count, data.members.previous],
      ['Bài được duyệt', data.posts.count, data.posts.previous],
      ['Lượt mở tài liệu', data.opens.count, data.opens.previous],
      ['Báo cáo đã xử lý', data.resolved.count, data.resolved.previous],
      [], ['Ngày', 'Thành viên mới', 'Bài đã duyệt'], ...data.timeline.map(row => [row.date, row.members, row.posts]),
      [], ['Danh mục', 'Bài đã duyệt'], ...data.categories.map(row => [row.name, row.count]),
      [], ['Trường', 'Thành viên mới', 'Bài đã duyệt'], ...data.schools.map(row => [row.name, row.members, row.posts]),
    ]));
  }

  function toggleFilters() { setShowFilters(value => !value); }
  function toggleOrder() { resetList(); setAscending(value => !value); }
  function scrollToDetail(y: number) {
    detailOffset.current = y;
    scroll.current?.scrollTo({ y });
  }
  function selectDetail(id: string, current: string, set: (id: string) => void) {
    set(id); setNote('');
    if (!columns && id === current) scroll.current?.scrollTo({ y: detailOffset.current });
  }
  function bulkApprove() {
    setConfirmation({
      title: 'Duyệt ' + selected.length + ' bài đăng?', description: 'Xác nhận bạn đã kiểm tra nội dung và danh mục của tất cả bài đã chọn.', label: 'Xác nhận duyệt',
      action: async () => { await api('/admin/posts/bulk-approve', 'POST', { ids: selected }); resetList(); update(); },
    });
  }
  function changeAccountStatus(item: AccountDetail, status: string) {
    setConfirmation({ title: (status==='active'?'Khôi phục':status==='locked'?'Khóa':'Hạn chế') + ' tài khoản?', description: item.name + '\nLý do xử lý · ' + note.trim(),
      label: status === 'active' ? 'Khôi phục' : status === 'locked' ? 'Khóa tài khoản' : 'Hạn chế', danger: status === 'locked', action: async () => {
        await api('/admin/users/' + item.id + '/status', 'PATCH', { status, reason: note });
        setNote(''); update();
      },
    });
  }
  async function decideReport(item: Report, action: string) {
    await api('/admin/reports/' + item.id + '/decision', 'POST', { action, note });
    setNote(''); setReportStatus(action === 'review' ? 'reviewing' : 'resolved'); update();
  }
  function confirmRemoval(item: Report) {
    setConfirmation({
      title: 'Gỡ bài đăng?', description: 'Bài sẽ bị ẩn khỏi danh mục. Các giao dịch đã tạo vẫn có thể tiếp tục.',
      label: 'Gỡ bài', danger: true, action: () => decideReport(item, 'remove'),
    });
  }

  const railStyle = (active: boolean) => ({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) =>
    [layout.navItem, (hovered || pressed) && layout.navHover, active && layout.navActive];
  function navItem(item: typeof desktopNav[number]) {
    const active = tab === item.key;
    const count = item.key === 'screen' ? summary.data?.pending : item.key === 'reports' && summary.data ? summary.data.reports + summary.data.reviewing : null;
    return <Pressable accessibilityRole="button" accessibilityLabel={item.title} accessibilityState={{ selected: active }} key={item.key} onPress={() => go(item.key)}
      style={railStyle(active)}>
      <Icon name={item.icon} size={19} color={active ? colors.onAccent : colors.railIcon} />
      <Text numberOfLines={1} style={[layout.navText, active && layout.navTextActive]}>{item.title}</Text>
      {!!count && <Text style={[layout.navBadge, active && layout.navBadgeActive]}>{number(count)}</Text>}
    </Pressable>;
  }
  const header = profileId ? 'Hồ sơ công khai' : userId ? 'Hồ sơ thành viên' : postId ? 'Chi tiết duyệt bài' : schoolId ? 'Chi tiết trường' : headings[tab].title;
  return <SafeAreaView style={layout.safe} edges={desktop ? [] : ['top', 'bottom']}>
    <View style={layout.shell}>
      {desktop && <ScrollView style={{ width: 232, flexGrow: 0 }} contentContainerStyle={[layout.sidebar, { flexGrow: 1 }]}>
        <View style={layout.brand}><View style={layout.logo}><Icon name="book-outline" color={colors.onAccent} size={22} /></View>
          <View><Text style={layout.brandText}>EduShare</Text><Text style={layout.brandKicker}>TRUNG TÂM QUẢN TRỊ</Text></View></View>
        <Text style={layout.navKicker}>QUẢN TRỊ</Text>
        <View style={layout.nav}>{desktopNav.map(navItem)}</View>
        <View style={layout.sidebarRule} />
        <Pressable accessibilityRole="button" accessibilityLabel="Cài đặt hệ thống" onPress={() => go('settings')} accessibilityState={{ selected: tab === 'settings' }} style={railStyle(tab === 'settings')}>
          <Icon name="settings-outline" color={tab === 'settings' ? colors.onAccent : colors.railIcon} />
          <Text style={[layout.navText, tab === 'settings' && layout.navTextActive]}>Cài đặt hệ thống</Text>
        </Pressable>
        <View style={s.flex} />
        <View style={[s.row,layout.account]}>
          <Avatar person={me}/><View style={s.flex}><Text style={layout.accountName} numberOfLines={1}>{me.name}</Text><Text style={layout.accountRole}>Quản trị viên</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Đăng xuất" onPress={logout} disabled={logoutBusy} style={{padding:8}}>
            <Icon name="log-out-outline" color={colors.railIcon} />
          </Pressable>
        </View>
      </ScrollView>}
      <View style={s.flex}>
        <View style={[layout.top, !desktop && layout.mobileTop]}>
          {desktop ? <><Text style={[s.body, s.flex]}>Quản trị  /  <Text style={s.bold}>{header}</Text></Text>
            <View style={layout.globalSearch}><Search value={globalQuery} onChange={setGlobalQuery} placeholder={tab === 'users' ? 'Tìm thành viên…' : 'Tìm tài liệu hoặc người đăng…'} onSubmit={() => {
              if (globalQuery.trim()) go(tab === 'users' ? 'users' : 'posts', globalQuery.trim());
            }} /></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Báo cáo vi phạm" onPress={() => go('reports')}><Icon name="notifications-outline" color={colors.goldInk} size={22} /></Pressable>
          </> : <View style={[layout.brand, s.flex]}><View style={layout.logo}><Icon name="book-outline" color={colors.onAccent} size={20} /></View>
            <View><Text style={layout.mobileBrand}>EduShare</Text><Text style={s.label}>QUẢN TRỊ</Text></View></View>}
          <Pressable accessibilityRole="button" accessibilityLabel="Phiên quản trị" style={s.row} onPress={() => go('settings')}>
            <Avatar person={me} />{desktop && <View><Text style={s.bold}>{me.name}</Text><Text style={s.muted}>Quản trị viên</Text></View>}
          </Pressable>
        </View>
        <ListScroll.Provider value={listeners}>
        <ScrollView ref={scroll} scrollEventThrottle={64}
          onScroll={({nativeEvent:e})=>{
            listeners.forEach(check=>check());
            if(!directoryOpen)return;
            if(schoolScroll.current.restore)return;
            schoolScroll.current.y=e.contentOffset.y;
            loadMoreSchools(e.contentSize.height,e.contentOffset.y+e.layoutMeasurement.height);
          }}
          keyboardShouldPersistTaps="handled" contentContainerStyle={[layout.content, desktop && layout.contentWide]}>
          {(notice || logoutError) !== '' && <View style={layout.notice}><Icon name="information-circle-outline" /><Text accessibilityLiveRegion="polite" style={[s.body, s.flex]}>{notice || logoutError}</Text></View>}
          {busy && <ActivityIndicator accessibilityLabel="Đang xử lý" color={colors.navy} />}
          {!!(summary.error || scoped.error) && tab !== 'settings' && <Panel><Text style={s.body}>{scoped.error || summary.error}</Text><Action label="Tải lại tổng quan" onPress={update} /></Panel>}
          {tab === 'overview' && <OverviewScreen controls={controls} activePeriod={activePeriod} desktop={desktop} columns={columns} overview={overview} scopeLabel={scopeLabel} recent={recent} go={go}
            highPriority={() => { go('reports'); setPriority('high'); }} openPost={id => { go('posts'); openPost(id); }} update={update} />}
          {(tab==='ledger'||tab==='transactions') && <Operations key={tab} api={api} version={version} update={update} desktop={desktop} ledger={tab==='ledger'} top={()=>scroll.current?.scrollTo({y:0,animated:false})}/>}
          {tab === 'policy' && <PolicyScreen confirm={setConfirmation} api={api} version={version} update={update} desktop={desktop}/>}
          {tab === 'screen' && <View style={postId ? {display:'none'} : s.stack}><Screening confirm={setConfirmation} key={scope} controls={controls} scope={scope} hidden={!!postId} api={api} version={version} update={update} desktop={desktop} open={openPost}/></View>}
          {(tab === 'posts'||((tab==='screen'||tab==='stats')&&!!postId)) && (postId ? renderResult(post, item => <PostDetail key={item.id} item={item} retry={()=>void perform(async()=>{await api('/admin/screening/'+item.id+'/retry','POST');update()},'Đã đưa vào hàng đợi.')} compare={previewPdf} columns={columns} fromSchool={!!schoolId} fromReport={!!returnReportId}
            backPost={backPost} pdfPreview={pdfPreview} busy={busy} previewPdf={inline => previewPdf(item, inline)}
            checked={checked} toggleCheck={label => toggle(checked, label, setChecked)} note={note} setNote={setNote} decidePost={(decision, pages) => decidePost(item, decision, pages)} />, update) :
            <ModerationScreen controls={controls} scoped={!!scope} desktop={desktop} overview={overview} stats={stats} busy={busy} postStatus={postStatus} query={query} showFilters={showFilters}
              ascending={ascending} category={category} postType={postType} posts={posts} selected={selected}
              onStatus={key => applyFilter(setPostStatus, key)} search={search} toggleFilters={toggleFilters} toggleOrder={toggleOrder}
              onCategory={key => applyFilter(setCategory, key)} onType={key => applyFilter(setPostType, key)} bulkApprove={bulkApprove}
              onSelect={id => {
                if(selected.length>=25 && !selected.includes(id)){setNotice('Mỗi lần chỉ duyệt tối đa 25 bài.');return;}
                toggle(selected, id, setSelected);
              }} openPost={openPost} postsExport={postsExport} update={update} />)}
          {(tab === 'users'||tab === 'stats') && !!profileId && <PublicProfile columns={columns} profile={profile} update={update} close={()=>{setProfileId('');scroll.current?.scrollTo({y:0,animated:false})}}/>}
          {tab === 'users' && !profileId && <UsersScreen controls={controls} desktop={desktop} overview={overview} query={query} search={search} userStatus={userStatus}
            onStatus={key => applyFilter(setUserStatus, key)} showFilters={showFilters} toggleFilters={toggleFilters} ascending={ascending} toggleOrder={toggleOrder}
            role={role} onRole={key => applyFilter(setRole, key)} users={users} userId={userId} select={id => {setUserId(id);setNote('');scroll.current?.scrollTo({y:0,animated:false})}}
            details={userId && renderResult(account, item => <UserDetail columns={columns} item={item} note={note} setNote={setNote} busy={busy} setProfileId={id=>{setProfileId(id);scroll.current?.scrollTo({y:0,animated:false})}}
              statusChange={status => changeAccountStatus(item, status)} />, update)}
            close={() => { setUserId(''); scroll.current?.scrollTo({ y: 0 }); }}
            update={update} />}
          {tab === 'reports' && <ReportsScreen controls={controls} scoped={!!scope} desktop={desktop} columns={columns} overview={overview} stats={stats} busy={busy} reportsExport={reportsExport}
            reportStatus={reportStatus} onStatus={key => applyFilter(setReportStatus, key)} query={query} search={search} priority={priority}
            onPriority={key => applyFilter(setPriority, key)} reports={reports} reportId={reportId} select={id => {selectDetail(id,reportId,setReportId);if(!desktop)top()}}
            details={reportId && renderResult(report, item => <ReportDetail desktop={desktop} item={item} note={note} setNote={setNote} busy={busy} setPhoto={setPhoto}
              openPost={(id, source) => { setTab('posts'); openPost(id, source); }} onRemove={() => confirmRemoval(item)}
              onReview={() => void perform(() => decideReport(item, 'review'), 'Đã chuyển sang đang xử lý.')}
              onDismiss={() => void perform(() => decideReport(item, 'dismiss'), 'Đã xử lý báo cáo.')} />, update)}
            onDetailLayout={scrollToDetail} update={update} />}
          {tab === 'stats' && !schoolId && <Choices horizontal={!desktop} options={[{key:'schools',label:'Theo trường'},{key:'activity',label:'Hoạt động chung'},{key:'ai',label:'Hiệu quả AI'}]} selected={statsTab} choose={v=>{resetSchools();setStatsTab(v);top()}}/>}
          {tab === 'stats' && statsTab==='schools' && <View style={postId||profileId?{display:'none'}:s.stack}>
            <SchoolStats api={api} version={version} update={update} desktop={desktop} columns={columns}
              limit={schoolLimit} reset={resetSchools} schoolId={schoolId} select={selectSchool} profile={id=>{setProfileId(id);top()}} post={openPost}/>
          </View>}
          {tab === 'stats' && statsTab==='ai' && <ScreeningStats api={api} version={version} period={statsPeriod} setPeriod={setStatsPeriod}
            desktop={desktop} columns={columns} busy={busy} update={update} download={rows=>void perform(()=>exportCsv('edushare-hieu-qua-ai.csv',rows))}/>}
          {tab === 'stats' && statsTab==='activity' && <StatsScreen stats={stats} busy={busy} desktop={desktop} columns={columns} period={statsPeriod} setPeriod={setStatsPeriod} statsExport={statsExport} update={update} />}
          {tab === 'settings' && <SystemSettings api={api} desktop={desktop} update={update} version={version} go={go} logout={logout} logoutBusy={logoutBusy}/>}
        </ScrollView>
        </ListScroll.Provider>
        {!desktop && <MobileAdminNav tab={tab} go={go} logout={logout} logoutBusy={logoutBusy}
          pending={summary.data?.pending ?? 0} reports={summary.data ? summary.data.reports + summary.data.reviewing : 0} />}
      </View>
    </View>
    <Modal visible={!!photo} transparent animationType="fade" onRequestClose={() => setPhoto('')}>
      <View style={layout.overlay}><View style={layout.dialog}>
        {!!photo && <Image source={{ uri: photo }} accessibilityLabel="Ảnh minh chứng" style={layout.fullEvidence} resizeMode="contain" />}
        <Action label="Đóng ảnh" icon="close" onPress={() => setPhoto('')} />
      </View></View>
    </Modal>
    <Modal visible={!!confirmation} transparent animationType="fade" onRequestClose={() => setConfirmation(undefined)}>
      {!!confirmation && <View style={layout.overlay}><View style={layout.dialog}>
        <View style={s.between}>
          <View style={[s.metricIcon, confirmation.danger && {backgroundColor: colors.pink}]}>
            <Icon name={confirmation.danger ? 'warning-outline' : 'shield-checkmark-outline'} color={confirmation.danger ? colors.red : colors.navy} size={24} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng hộp thoại" onPress={() => setConfirmation(undefined)} style={{padding: 9}}>
            <Icon name="close" color={colors.muted} />
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={s.h2}>{confirmation.title}</Text>
        <ScrollView style={{flexShrink: 1}}><Text style={s.body}>{confirmation.description}</Text></ScrollView>
        <View style={[s.wrap, {justifyContent: 'flex-end'}]}><Action label="Hủy" onPress={() => setConfirmation(undefined)} />
          <Action label={confirmation.label} disabled={busy} kind={confirmation.danger ? 'destructive' : 'strong'} onPress={() => {
            const action = confirmation.action;
            setConfirmation(undefined);
            void perform(action, 'Đã lưu quyết định.');
          }} /></View>
      </View></View>}
    </Modal>
  </SafeAreaView>;
}
