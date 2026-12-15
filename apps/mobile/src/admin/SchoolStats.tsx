import { useState } from 'react';
import { Switch, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { bookListingCategory } from '../../../../packages/contracts';
import { useData, useDebounced } from './data';
import { exportCsv } from './exportCsv';
import { layout } from './layout';
import { type Api, type Page, type Post, number } from './models';
import { heading, renderResult } from './screenParts';
import { Action, Avatar, Cover, Empty, Icon, MetricGrid, Pagination, Panel, Search, colors, s } from './ui';

type School = { id: string; name: string; region: string; members: number; posts: number; pending: number };
type Directory = { rows: School[]; regions: string[] };
type Student = { id: string; name: string; avatar?: string; major?: string };
type DocumentRow = Pick<Post, 'id' | 'title' | 'cover' | 'type' | 'category'> & { owner: string };
type Row = Student | DocumentRow;
type Props = {
  top: () => void;
  api: Api;
  version: number;
  update: () => void;
  desktop: boolean;
  columns: boolean;
  schoolId: string;
  select: (id: string) => void;
  profile: (id: string) => void;
  post: (id: string) => void;
};
const route = '/admin/stats/schools';
const periods = ['Toàn thời gian', '7 ngày', '30 ngày', '90 ngày'];
const fold = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd').trim();
const category = (post: DocumentRow) =>
  post.type === 'digital' ? 'PDF' : post.category === bookListingCategory ? 'Sách' : 'Photo';

function Filter({
  title,
  short,
  options,
  value,
  change,
}: {
  title: string;
  short?: boolean;
  options: string[];
  value: string;
  change: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, search] = useState('');
  const close = () => {
    setOpen(false);
    search('');
  };
  const list = options.filter((item) => fold(item).includes(fold(q)));
  return (
    <>
      <Action label={short && value === options[0]?'Toàn quốc':value} icon="chevron-down" onPress={() => setOpen(true)} />
      <Modal transparent visible={open} onRequestClose={close} animationType="fade">
        <View style={layout.overlay}>
          <View style={[layout.dialog, { maxWidth: 440 }]}>
            <View style={s.between}>
              <Text style={s.h2}>{title}</Text>
              <Action label="Đóng" onPress={close} />
            </View>
            {options.length > 10 && <Search value={q} onChange={search} placeholder="Tìm tỉnh hoặc thành phố" />}
            <ScrollView keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }}>
              {!list.length && <Empty label="Không tìm thấy tỉnh thành." />}
              {list.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  accessibilityLabel={item}
                  accessibilityState={{ selected: item === value }}
                  onPress={() => {
                    change(item);
                    close();
                  }}
                  style={[layout.tableRow, item === value && layout.selected]}
                >
                  <Icon name={options.length > 10 ? 'location-outline' : 'calendar-outline'} />
                  <Text style={[s.body, s.flex]}>{item}</Text>
                  {item === value && <Icon name="checkmark" />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const endpoint = (id: string, kind: string, days: number) => route + '/' + id + '/' + kind + '?days=' + days;
function SchoolList({
  api,
  version,
  update,
  schoolId,
  columns,
  profile,
  post,
  kind,
  days,
}: Props & { kind: 'members' | 'posts'; days: number }) {
  const [q, search] = useState('');
  const [page, go] = useState(1);
  const term = useDebounced(q);
  const people = kind === 'members';
  const result = useData<Page<Row>>(
    api,
    endpoint(schoolId, kind, days) + '&page=' + page + '&q=' + encodeURIComponent(term),
    version,
  );
  const title = people ? (days ? 'Thành viên mới' : 'Thành viên') : 'Tài liệu đã duyệt';
  return (
    <Panel stretch={columns} title={title} action={<Text style={layout.navBadge}>{result.data?.total ?? '…'}</Text>}>
      <Search
        value={q}
        onChange={(v) => {
          search(v);
          go(1);
        }}
        placeholder={people ? 'Tìm thành viên...' : 'Tìm tài liệu...'}
      />
      {renderResult(
        result,
        (data) => (
          <>
            {!data.rows.length && (
              <Empty label={term ? 'Không có kết quả phù hợp.' : 'Chưa có dữ liệu trong khoảng thời gian này.'} />
            )}
            <View style={columns && { flexGrow: 1 }}>
              {data.rows.map((row) => {
                const member = 'name' in row;
                return (
                  <Pressable
                    accessibilityRole="button"
                    key={row.id}
                    accessibilityLabel={member ? row.name : row.title}
                    style={[layout.tableRow, columns && { minHeight: 72, paddingVertical: 6 }]}
                    onPress={() => (member ? profile(row.id) : post(row.id))}
                  >
                    {member ? <Avatar person={row} /> : <Cover post={row} />}
                    <View style={s.flex}>
                      <Text numberOfLines={columns ? 2 : undefined} style={[s.bold, columns && { lineHeight: 20 }]}>
                        {member ? row.name : row.title}
                      </Text>
                      <Text numberOfLines={columns ? 1 : undefined} style={s.muted}>
                        {member ? row.major || 'Chưa cập nhật ngành' : row.owner}
                      </Text>
                    </View>
                    {!member && (
                      <Text
                        style={[
                          layout.navBadge,
                          row.type === 'digital' && { backgroundColor: colors.pink, color: colors.red },
                        ]}
                      >
                        {category(row)}
                      </Text>
                    )}
                    <Icon name="chevron-forward" size={16} />
                  </Pressable>
                );
              })}
            </View>
            <Pagination total={data.total} page={page} limit={6} go={go} />
          </>
        ),
        update,
      )}
    </Panel>
  );
}

async function allRows<T>(api: Api, path: string) {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const batch = await api<Page<T>>(path + '&export=1&limit=100&page=' + page);
    rows.push(...batch.rows);
    if (!batch.rows.length || rows.length >= batch.total) return rows;
  }
}

export function SchoolStats(props: Props) {
  const { api, version, desktop, columns, schoolId, select, update } = props;
  const [activeOnly,setActiveOnly]=useState(false);
  const all = 'Tất cả 63 tỉnh thành';
  const [region, setRegion] = useState(all);
  const [period, setPeriod] = useState(periods[0]);
  const [q, search] = useState('');
  const [sort, setSort] = useState<'members' | 'posts'>('posts');
  const [asc, setAsc] = useState(false);
  const [page, go] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const days = parseInt(period, 10) || 0;
  const result = useData<Directory>(api, route + '?days=' + days, version);
  const memberTitle = days ? 'Thành viên mới' : 'Thành viên';
  const back = (
    <Action
      label="Quay lại danh sách trường"
      kind="text"
      icon="arrow-back"
      onPress={() => {
        setError('');
        select('');
      }}
    />
  );
  return renderResult(
    result,
    ({ rows, regions }) => {
      const school = rows.find((r) => r.id === schoolId);
      if (schoolId && !school)
        return (
          <>
            {back}
            <Empty label="Không tìm thấy trường." />
          </>
        );
      const filtered = rows
        .filter(
          (r) =>
            (region === all || r.region === region) &&
            (desktop || !activeOnly || r.members+r.posts+r.pending>0) &&
            fold(r.name + ' ' + (r.id.startsWith('other-') ? '' : r.id)).includes(fold(q)),
        )
        .sort(
          (a, b) =>
            (asc ? 1 : -1) * (a[sort] - b[sort]) ||
            b.members - a.members ||
            b.posts - a.posts ||
            a.name.localeCompare(b.name, 'vi') ||
            a.id.localeCompare(b.id),
        );
      const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / 10)));
      const last = Math.ceil(filtered.length / 10);
      const pages = Array.from({ length: last }, (_, i) => i + 1).filter(
        (n) =>
          n === 1 ||
          n === last ||
          Math.abs(n - current) <= 1 ||
          (current === 1 && n === 3) ||
          (current === last && n === last - 2),
      );
      const members = school?.members ?? filtered.reduce((n, r) => n + r.members, 0);
      const posts = school?.posts ?? filtered.reduce((n, r) => n + r.posts, 0);
      const order = (key: typeof sort, label: string) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Sắp xếp theo ' + label}
          style={[s.row, desktop && { flex: 1 }]}
          onPress={() => {
            setAsc(key === sort ? !asc : false);
            setSort(key);
            go(1);
          }}
        >
          <Text style={s.bold}>{label}</Text>
          <Icon size={15} name={key === sort ? (asc ? 'arrow-up' : 'arrow-down') : 'swap-vertical'} />
        </Pressable>
      );
      async function download() {
        setBusy(true);
        setError('');
        try {
          if (!school) {
            await exportCsv('edushare-truong.csv', [
              [period, region],
              ['Trường', 'Tỉnh thành', memberTitle, 'Tài liệu đã duyệt'],
              ...filtered.map((r) => [r.name, r.region, r.members, r.posts]),
            ]);
            return;
          }
          const [students, docs] = await Promise.all([
            allRows<Student>(api, endpoint(school.id, 'members', days)),
            allRows<DocumentRow>(api, endpoint(school.id, 'posts', days)),
          ]);
          await exportCsv('edushare-' + school.id + '.csv', [
            [school.name, school.region, period],
            [memberTitle, 'Đã duyệt', 'Chờ duyệt'],
            [members, posts, school.pending],
            [],
            [memberTitle, 'Ngành học'],
            ...students.map((u) => [u.name, u.major || '']),
            [],
            ['Tài liệu đã duyệt', 'Người đăng', 'Loại'],
            ...docs.map((d) => [d.title, d.owner, category(d)]),
          ]);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }
      const exportButton = (
        <Action
          label={busy ? 'Đang xuất…' : 'Xuất báo cáo'}
          icon="download-outline"
          kind="strong"
          disabled={busy}
          onPress={download}
        />
      );
      const people = { title: memberTitle, value: members, icon: 'people-outline' as const };
      const approved = { title: 'Tài liệu đã duyệt', value: posts, icon: 'documents-outline' as const };
      return (
        <>
          {!!error && <Text style={{ color: colors.red }}>{error}</Text>}
          {school ? (
            <>
              <View style={{ alignSelf: 'flex-start' }}>{back}</View>
              {heading(school.name, [school.region, period].filter(Boolean).join(' · '), exportButton)}
              <MetricGrid
                wide={desktop}
                items={[people, approved, { title: 'Chờ duyệt', value: school.pending, icon: 'time-outline' }]}
              />
              <View style={[layout.split, columns && { flexDirection: 'row', alignItems: 'stretch' }]}>
                <View style={columns && s.flex}>
                  <SchoolList {...props} days={days} kind="members" />
                </View>
                <View style={columns && { flex: 1.35 }}>
                  <SchoolList {...props} days={days} kind="posts" />
                </View>
              </View>
            </>
          ) : (
            <>
              {heading(desktop?'Cộng đồng theo trường':'Thống kê', '', exportButton)}
              <MetricGrid
                wide={desktop}
                items={[
                  {
                    title: desktop?'Trường và cơ sở đào tạo':'Trường',
                    value: filtered.filter((r) => r.name !== 'Trường chưa xác định').length,
                    icon: 'school-outline',
                  },
                  desktop ? people : {...people,title: days?'TV mới':'Thành viên'},
                  desktop ? approved : {...approved,title:'Đã duyệt'},
                ]}
              />
              <Panel>
                <View style={desktop ? s.row : s.stack}>
                  <View style={desktop && s.flex}>
                    <Search
                      value={q}
                      onChange={(v) => {
                        search(v);
                        go(1);
                      }}
                      placeholder="Tìm tên trường..."
                    />
                  </View>
                  <View style={desktop ? {flexDirection:'row',gap:8} : s.wrap}>
                  <Filter
                    title="Tỉnh thành" short={!desktop}
                    options={[all, ...regions]}
                    value={region}
                    change={(v) => {
                      setRegion(v);
                      go(1);
                    }}
                  />
                  <Filter
                    title="Thời gian"
                    options={periods}
                    value={period}
                    change={(v) => {
                      setPeriod(v);
                      go(1);
                    }}
                  />
                  </View>
                </View>
                {!desktop && <View style={s.between}><Text style={s.bold}>Chỉ trường có hoạt động</Text><Switch accessibilityLabel="Chỉ trường có hoạt động" value={activeOnly} onValueChange={v=>{setActiveOnly(v);go(1)}} trackColor={{true:colors.green}}/></View>}
                <View
                  style={[
                    desktop ? layout.tableHeading : s.wrap,
                    { backgroundColor: colors.mint, padding: 10, borderRadius: 9 },
                  ]}
                >
                  {desktop && <Text style={[s.bold, { flex: 2 }]}>Trường đại học</Text>}
                  {order('members', memberTitle)}
                  {order('posts', 'Tài liệu đã duyệt')}
                  {desktop && <Text style={[s.bold, { width: 70 }]}>Chi tiết</Text>}
                </View>
                <View>
                  {filtered.slice((current - 1) * 10, current * 10).map((r) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={'Xem ' + r.name + ' ' + r.region}
                      key={r.id}
                      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                        layout.tableRow,
                        (pressed || hovered) && { backgroundColor: colors.bg },
                      ]}
                      onPress={() => {
                        setError('');
                        select(r.id);
                      }}
                    >
                      <View style={[s.row, { flex: 2 }]}>
                        <Icon name="school-outline" />
                        <View style={s.flex}>
                          <Text style={s.bold}>{r.name}</Text>
                          {(!desktop || r.id.startsWith('other-')) && !!r.region && (
                            <Text style={s.muted}>{r.region}</Text>
                          )}
                          {!desktop && (
                            <Text style={s.muted}>
                              {number(r.members)} {memberTitle.toLowerCase()} · {number(r.posts)} bài đã duyệt
                            </Text>
                          )}
                        </View>
                      </View>
                      {desktop && (
                        <>
                          <Text style={[s.body, s.flex]}>{number(r.members)}</Text>
                          <Text style={[s.body, s.flex]}>{number(r.posts)}</Text>
                        </>
                      )}
                      <Text style={[s.bold, { color: colors.green, width: 70, textAlign: 'center' }]}>Xem →</Text>
                    </Pressable>
                  ))}
                </View>
                {!filtered.length && <Empty label="Không có trường phù hợp." />}
                {desktop && last > 1 ? (
                  <View style={s.between}>
                    <Text style={s.muted}>
                      {(current - 1) * 10 + 1}–{Math.min(current * 10, filtered.length)} trong {filtered.length}
                    </Text>
                    <View style={s.row}>
                      <Action label="Trước" disabled={current === 1} onPress={() => go(current - 1)} />
                      {pages.map((n, i) => (
                        <View key={n} style={s.row}>
                          {i > 0 && n > pages[i - 1] + 1 && <Text style={s.muted}>…</Text>}
                          <Action label={String(n)} kind={n === current ? 'strong' : 'plain'} onPress={() => go(n)} />
                        </View>
                      ))}
                      <Action label="Sau" disabled={current === last} onPress={() => go(current + 1)} />
                    </View>
                  </View>
                ) : (
                  <Pagination total={filtered.length} page={current} limit={10} go={n=>{go(n);props.top()}} />
                )}
              </Panel>
            </>
          )}
        </>
      );
    },
    update,
  );
}
