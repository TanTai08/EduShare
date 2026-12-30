// Tra cứu người dùng và thay đổi trạng thái tài khoản.
import { ListEnd, type Feed } from './InfiniteList';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../components/Typography';
import { type AccountDetail, type Member, type Overview, type Page, date, labels, number, shortId } from './models';
import { Action, Icon, Avatar, Choices, Empty, Field, MetricGrid, Panel, Pill, Search, s, colors } from './ui';
import { layout } from './layout';
import { heading, options, renderResult, type Resource } from './screenParts';

export function DetailRow({ label, value }: { label: string; value?: string }) {
  return (
    <View style={[layout.priority, { paddingVertical: 14 }]}>
      <Text style={[s.muted, { flex: 1 }]}>{label}</Text>
      <Text style={[s.bold, { flex: 1.6 }]}>{value || '—'}</Text>
    </View>
  );
}
export function Identity({ person, caption }: { person: { name: string; avatar?: string }; caption: string }) {
  return (
    <View style={[s.row, { padding: 16, borderRadius: 12, backgroundColor: colors.tint }]}>
      <Avatar person={person} size={48} />
      <View style={s.flex}>
        <Text style={s.h2}>{person.name}</Text>
        <Text style={s.muted}>{caption}</Text>
      </View>
    </View>
  );
}
export function UsersScreen({
  controls,
  desktop,
  overview,
  query,
  search,
  userStatus,
  onStatus,
  showFilters,
  toggleFilters,
  ascending,
  toggleOrder,
  role,
  onRole,
  users,
  userId,
  select,
  details,
  close,
  update,
}: {
  desktop: boolean;
  overview?: Overview;
  controls: ReactNode;
  query: string;
  search: (v: string) => void;
  userStatus: string;
  onStatus: (key: string) => void;
  showFilters: boolean;
  toggleFilters: () => void;
  ascending: boolean;
  toggleOrder: () => void;
  role: string;
  onRole: (key: string) => void;
  users: Feed<Page<Member>>;
  userId: string;
  select: (id: string) => void;
  details: ReactNode;
  close: () => void;
  update: () => void;
}) {
  if (userId)
    return (
      <>
        <View style={{ alignSelf: 'flex-start' }}>
          <Action label="Về danh sách người dùng" icon="arrow-back" kind="text" onPress={close} />
        </View>
        {details}
      </>
    );
  return (
    <>
      {heading('Người dùng', desktop?'Theo dõi thành viên, vai trò và trạng thái tài khoản.':undefined, desktop?undefined:controls)}
      {desktop && controls}
      {overview && (
        <MetricGrid
          wide={desktop}
          highlight={Math.max(0, ['', 'active', 'restricted', 'locked'].indexOf(userStatus))}
          items={[
            { title: 'Tổng tài khoản', value: overview.users, icon: 'people-outline' },
            { title: 'Hoạt động', value: overview.active, icon: 'person-circle-outline' },
            { title: 'Hạn chế', value: overview.restricted, icon: 'alert-circle-outline' },
            { title: 'Đã khóa', value: overview.locked, icon: 'lock-closed-outline' },
          ]}
        />
      )}
      <Panel>
        <View style={desktop ? s.between : s.stack}>
          {desktop && <Text style={s.h2}>Danh sách người dùng</Text>}
          <View style={desktop && { flex: 1, maxWidth: 445 }}>
            <Search value={query} onChange={search} placeholder="Tìm tên, email hoặc mã người dùng…" />
          </View>
          {desktop && <View style={s.wrap}>
            <Action label={labels[role] || 'Vai trò'} icon="options-outline" onPress={toggleFilters} />
            <Action label={ascending ? 'Cũ nhất ↑' : 'Mới nhất ↓'} onPress={toggleOrder} />
          </View>}
        </View>
        {showFilters && <Choices options={options(['', 'student', 'admin'])} selected={role} choose={onRole} />}
        <Choices horizontal={!desktop} options={options(['', 'active', 'restricted', 'locked'])} selected={userStatus} choose={onStatus} />
        {renderResult(
          users,
          (value) => (
            <>
              {desktop && !!value.rows.length && (
                <View style={layout.tableHeading}>
                  {['Thành viên', 'Trường', 'Vai trò', 'Trạng thái', 'Thao tác'].map((name, i) => (
                    <Text key={name} style={[s.label, i === 4 ? { width: 95 } : { flex: i < 2 ? 1.8 : 1 }]}>
                      {name}
                    </Text>
                  ))}
                </View>
              )}
              {!value.rows.length && <Empty label="Không tìm thấy người dùng." />}
              {value.rows.map((item) => !desktop ? (
                <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Chi tiết '+item.name} onPress={()=>select(item.id)}
                  style={[s.row,{paddingVertical:8,borderBottomWidth:1,borderColor:colors.line,gap:7}]}>
                  <Avatar person={item} size={32}/>
                  <View style={s.flex}><Text style={s.bold}>{item.name}</Text>
                    <Text style={s.muted} numberOfLines={2}>{item.school || 'Chưa chọn trường'}</Text>
                  </View>
                  <Pill value={item.status}/><Icon name="chevron-forward" size={14}/>
                </Pressable>
              ) : (
                <View key={item.id} style={[layout.tableRow, !desktop && layout.mobileRow]}>
                  <View style={[s.row, desktop && { flex: 1.8 }]}>
                    <Avatar person={item} />
                    <View style={s.flex}>
                      <Text style={s.bold}>{item.name}</Text>
                      <Text style={s.muted}>{shortId(item.id, 'ND')}</Text>
                    </View>
                    {!desktop && <Pill value={item.status} />}
                  </View>
                  <Text style={[s.body, desktop && { flex: 1.8 }]}>{item.school || 'Chưa chọn trường'}</Text>
                  {desktop && (
                    <>
                      <Text style={[s.body, s.flex]}>{labels[item.role]}</Text>
                      <View style={[s.flex, { alignItems: 'flex-start' }]}>
                        <Pill value={item.status} />
                      </View>
                    </>
                  )}
                  <View style={desktop ? { width: 95 } : s.between}>
                    {!desktop && <Text style={s.muted}>{labels[item.role]}</Text>}
                    <Action label="Chi tiết" onPress={() => select(item.id)} />
                  </View>
                </View>
              ))}
              <ListEnd feed={users} />
            </>
          ),
          update,
        )}
      </Panel>
    </>
  );
}

export function UserDetail({
  item,
  note,
  setNote,
  busy,
  setProfileId,
  statusChange,
  columns,
}: {
  item: AccountDetail;
  note: string;
  setNote: (v: string) => void;
  busy: boolean;
  columns: boolean;
  setProfileId: (id: string) => void;
  statusChange: (key: string) => void;
}) {
  return (
    <>
      {heading(
        'Hồ sơ thành viên',
        shortId(item.id, 'ND'),
        <Action label="Hồ sơ công khai" kind="strong" onPress={() => setProfileId(item.id)} />,
      )}
      <View style={[layout.split, columns && layout.splitRow]}>
        <View style={columns && { flex: 1.35 }}>
          <Panel title="Thông tin cá nhân">
            <Identity
              person={item}
              caption={[labels[item.role], item.school, item.region].filter(Boolean).join(' · ')}
            />
            <DetailRow label="Email" value={item.email} />
            <DetailRow label="Ngành học" value={item.major} />
            <DetailRow label="Tài liệu đã đăng" value={number(item.posts) + ' bài'} />
            <DetailRow label="Giao dịch hoàn tất" value={number(item.deals)} />
            <DetailRow
              label="Đánh giá"
              value={item.rating == null ? 'Chưa có đánh giá' : number(Math.round(item.rating * 10) / 10) + ' / 5'}
            />
            <DetailRow label="Số dư" value={number(item.points ?? 0) + ' EduPoints'} />
          </Panel>
        </View>
        <View style={columns && s.flex}>
          <Panel title="Quản lý tài khoản">
            <View style={s.between}>
              <Text style={s.muted}>Trạng thái</Text>
              <Pill value={item.status} />
            </View>
            <DetailRow label="Ngày tham gia" value={date(item.createdAt)} />
            {item.role === 'admin' ? (
              <Text style={s.muted}>Không thể thay đổi trạng thái quản trị viên tại đây.</Text>
            ) : (
              <>
                <Field label="Lý do thay đổi trạng thái" value={note} onChange={setNote} multiline />
                <Text style={[s.body, layout.notice]}>
                  Nhập lý do trước khi xác nhận. Thao tác sẽ được lưu vào nhật ký quản trị.
                </Text>
                {item.status !== 'active' && (
                  <Action
                    label="Khôi phục tài khoản"
                    kind="strong"
                    disabled={busy || !note.trim()}
                    onPress={() => statusChange('active')}
                  />
                )}
                {item.status === 'active' && (
                  <Action
                    label="Hạn chế tài khoản"
                    disabled={busy || !note.trim()}
                    onPress={() => statusChange('restricted')}
                  />
                )}
                {item.status !== 'locked' && (
                  <Action
                    label="Khóa tài khoản"
                    kind="danger"
                    disabled={busy || !note.trim()}
                    onPress={() => statusChange('locked')}
                  />
                )}
              </>
            )}
          </Panel>
        </View>
      </View>
    </>
  );
}

export type PublicMember = {
  name: string;
  avatar?: string;
  school?: string;
  region?: string;
  major?: string;
  joinedAt?: string;
  rating?: number;
  reviewCount: number;
  books: { id: string; title: string }[];
  reviews: { _id: string; rating: number; text?: string; author?: { name: string }; createdAt?: string }[];
};
export function PublicProfile({
  profile,
  close,
  update,
  columns,
}: {
  profile: Resource<PublicMember>;
  close: () => void;
  update: () => void;
  columns: boolean;
}) {
  return (
    <>
      {heading(
        'Hồ sơ công khai',
        'Thông tin thành viên chia sẻ với cộng đồng.',
        <Action label="Đóng hồ sơ công khai" icon="close" onPress={close} />,
      )}
      {renderResult(
        profile,
        (item) => (
          <View style={[layout.split, columns && layout.splitRow]}>
            <View style={columns && { flex: 1.35 }}>
              <Panel title="Thông tin thành viên">
                <Identity person={item} caption={item.school || 'Chưa chọn trường'} />
                <DetailRow label="Khu vực" value={item.region} />
                <DetailRow label="Ngành học" value={item.major} />
                <DetailRow label="Ngày tham gia" value={date(item.joinedAt)} />
                <DetailRow
                  label="Đánh giá"
                  value={item.rating == null ? 'Chưa có đánh giá' : number(Math.round(item.rating * 10) / 10) + ' / 5'}
                />
                <Text style={s.h2}>Tài liệu đang chia sẻ</Text>
                {item.books.length ? (
                  item.books.map((book) => (
                    <Text documentTitle key={book.id} style={s.body}>
                      {book.title}
                    </Text>
                  ))
                ) : (
                  <Text style={s.muted}>Chưa có tài liệu.</Text>
                )}
              </Panel>
            </View>
            <View style={columns && s.flex}>
              <Panel title="Đánh giá gần đây">
                {item.reviews.length ? (
                  item.reviews.map((r) => (
                    <View
                      key={r._id}
                      style={{ gap: 6, paddingBottom: 12, borderBottomWidth: 1, borderColor: colors.line }}
                    >
                      <View style={s.between}>
                        <Text style={s.bold}>{r.author?.name || 'Thành viên'}</Text>
                        <Text style={s.bold}>{r.rating} / 5</Text>
                      </View>
                      {!!r.text && <Text style={s.body}>{r.text}</Text>}
                      <Text style={s.muted}>{date(r.createdAt)}</Text>
                    </View>
                  ))
                ) : (
                  <Empty label="Chưa có đánh giá." />
                )}
              </Panel>
            </View>
          </View>
        ),
        update,
      )}
    </>
  );
}
