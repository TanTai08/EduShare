// Hiển thị các chỉ số tổng quan của hệ thống EduShare.
import type { ReactNode } from 'react';
import { PostRow } from './PostRow';
import { Pressable,View } from 'react-native';
import { Text } from '../components/Typography';
import { type Overview,type Page,type Post,date,number } from './models';
import { Action,Chart,Empty,Icon,MetricGrid,Panel,s } from './ui';
import { layout } from './layout';
import { headings } from './navigation';
import { heading,renderResult,tableHead,type Resource } from './screenParts';

export function OverviewScreen({ desktop, columns, overview, controls, scopeLabel, activePeriod, recent, go, highPriority, openPost, update }: {
  desktop: boolean; columns: boolean; overview?: Overview; controls: ReactNode; scopeLabel:string; activePeriod: boolean; recent: Resource<Page<Post>>;
  go: (view: 'posts' | 'users') => void; highPriority: () => void; openPost: (id: string) => void; update: () => void;
}) {
  const result = <T,>(resource: Resource<T>, render: (value: T) => ReactNode) => renderResult(resource, render, update);
  const rows=overview?.timeline||[];
  const recentCount=(key:'members'|'posts')=>rows.reduce((sum,r)=>sum+r[key],0);
  const bucket=rows[0]?.until && rows[0].date!==rows[0].until;
  const period=activePeriod && rows.length ? date(rows[0].date)+' – '+date(rows[rows.length-1].until) : '7 ngày gần nhất';
  return <>
    {heading('Tổng quan', desktop?headings.overview.subtitle:scopeLabel, desktop?<Text style={s.muted}>{date(new Date().toISOString())}</Text>:controls)}
    {desktop && controls}
    {overview && <MetricGrid highlight={2} wide={desktop} items={[
      { title: 'Người dùng', icon: 'people-outline', value: overview.users, hint: activePeriod?'Đăng ký trong kỳ':'+' + number(recentCount('members')) + ' trong 7 ngày' },
      { title: 'Tài liệu đã duyệt', icon: 'book-outline', value: overview.approved, hint: activePeriod?'Bài gửi trong kỳ':number(recentCount('posts')) + ' bài được duyệt trong 7 ngày' },
      { title: 'Chờ duyệt', icon: 'time-outline', value: overview.pending, hint: number(overview.pendingToday) + ' bài gửi hôm nay còn chờ' },
      { title: 'Báo cáo đang mở', icon: 'flag-outline', value: overview.reports + overview.reviewing, hint: number(overview.high) + ' ưu tiên cao' },
    ]} />}
    <View style={[layout.split, !desktop && {flexDirection:"column-reverse"}, columns && layout.splitRow]}>
      <View style={columns && { flex: 2 }}><Panel title="Hoạt động cộng đồng" subtitle={period + (bucket?' · Mốc dưới cột là ngày đầu mỗi nhóm':'') + ' · Theo ngày đăng ký và ngày duyệt'}>
        {!!rows.length && <Chart rows={rows} both />}
      </Panel></View>
      <View style={columns && s.flex}><Panel title="Ưu tiên xử lý">
        {overview ? <>
          {[
            { count: overview.pending, title: 'Bài đăng chờ duyệt', body: 'Kiểm tra nội dung và danh mục', press: () => go('posts') },
            { count: overview.high, title: 'Báo cáo ưu tiên cao', body: 'Xem minh chứng và lý do báo cáo', press: highPriority },
            { count: overview.restricted + overview.locked, title: 'Tài khoản đang bị giới hạn', body: 'Xem trạng thái thành viên', press: () => go('users') },
          ].filter(item=>desktop || item.count || item.title==="Bài đăng chờ duyệt").map(item => <Pressable key={item.title} style={layout.priority} accessibilityRole="button" onPress={item.press}>
            <View style={layout.priorityCount}><Text style={s.bold}>{number(item.count)}</Text></View>
            <View style={s.flex}><Text style={s.bold}>{item.title}</Text>{desktop && <Text style={s.muted}>{item.body}</Text>}</View><Icon name="chevron-forward" size={15} />
          </Pressable>)}
        </> : <Text style={s.muted}>Đang tải số liệu…</Text>}
      </Panel></View>
    </View>
    <Panel title="Bài đăng mới cần duyệt" action={<Action label="Xem tất cả →" kind="text" onPress={() => go('posts')} />}>
      {result(recent, value => value.rows.length ? <>{desktop && tableHead(['TÀI LIỆU', 'NGƯỜI ĐĂNG', 'HÌNH THỨC', 'TRẠNG THÁI', 'THAO TÁC'])}{value.rows.map(item => <PostRow key={item.id} item={item} desktop={desktop} compact onOpen={() => openPost(item.id)} />)}</>
        : <Empty label="Không có bài chờ duyệt." />)}
    </Panel>
  </>;
}
