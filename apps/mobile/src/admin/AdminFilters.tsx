import { listingLabels } from '../../../../packages/contracts';
import { labels } from './models';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, FlatList, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { academicRegions } from '../../../../packages/contracts';
import { Action, Field, Icon, Search, colors, s, type IconName } from './ui';
import { layout } from './layout';
import type { ViewName } from './navigation';
import type { Resource } from './screenParts';

export type FilterSchool = { id: string; name: string; region: string; majors: string[] };
export type Scope = { region?: string; school?: string; major?: string; period?: string; from?: string; to?: string };
export function scopeQuery(scope: Scope) {
  return Object.entries(scope)
    .filter(([, v]) => v)
    .map(([k, v]) => k + '=' + encodeURIComponent(v!))
    .join('&');
}
const periods = [
  { id: '', name: 'Toàn thời gian' },
  { id: '1', name: 'Hôm nay' },
  { id: '7', name: '7 ngày qua' },
  { id: '30', name: '30 ngày qua' },
  { id: '90', name: '90 ngày qua' },
  { id: 'custom', name: 'Tùy chọn ngày' },
];
const fold = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd').trim();
const display = (v: string) => v.split('-').reverse().join('/');
function parseDate(v: string) {
  const [d, m, y] = v.trim().split('/');
  const iso = y + '-' + m + '-' + d;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : '';
}
type Picker = 'region' | 'school' | 'major' | 'period' | 'custom';
const titles = {
  region: 'Tỉnh thành',
  school: 'Trường học',
  major: 'Ngành học',
  period: 'Thời gian',
  custom: 'Tùy chọn ngày',
};
const icons: Record<Picker, IconName> = {
  region: 'location-outline',
  school: 'school-outline',
  major: 'book-outline',
  period: 'calendar-outline',
  custom: 'calendar-outline',
};

type Extra = { role: string; category: string; postType: string; ascending: boolean };
const empty: Extra = { role: '', category: '', postType: '', ascending: false };

export function AdminFilters({
  value: applied,
  change: apply,
  extra,
  applyExtra,
  categories,
  tab,
  options,
  retry,
  desktop,
}: {
  extra: Extra;
  applyExtra: (v: Extra) => void;
  categories: string[];
  value: Scope;
  change: (v: Scope) => void;
  tab: ViewName;
  options: Resource<FilterSchool[]>;
  retry: () => void;
  desktop: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [sheet, show] = useState(false);
  const [draft, setDraft] = useState<Scope>({});
  const [local, setLocal] = useState(empty);
  const value = sheet && !desktop ? draft : applied;
  const change = desktop ? apply : setDraft;
  const [picker, open] = useState<Picker>();
  const [q, search] = useState('');
  const [from, setFrom] = useState(''),
    [to, setTo] = useState('');
  const start = parseDate(from),
    end = parseDate(to);
  const close = () => {
    open(undefined);
    search('');
  };
  const schools = (options.data ?? []).filter((r) => !value.region || r.region === value.region);
  const school = schools.find((r) => r.id === value.school);
  const selected = {
    region: value.region,
    school: value.school,
    major: value.major,
    period: value.from ? 'custom' : value.period,
    custom: '',
  };
  const defaults = {
    region: desktop ? 'Tất cả 63 tỉnh thành' : 'Toàn quốc',
    school: 'Tất cả trường',
    major: 'Tất cả ngành',
  };
  function list() {
    if (picker === 'region')
      return [{ id: '', name: defaults.region }, ...academicRegions.map(({ name }) => ({ id: name, name }))];
    if (picker === 'school')
      return [
        { id: '', name: defaults.school },
        ...schools
          .map((r) => ({ id: r.id, name: r.name, region: r.region }))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
      ];
    if (picker === 'major') {
      const names = new Set((school ? [school] : schools).flatMap((r) => r.majors));
      return [
        { id: '', name: defaults.major },
        ...[...names].sort((a, b) => a.localeCompare(b, 'vi')).map((name) => ({ id: name, name })),
      ];
    }
    return periods;
  }
  function choose(id: string) {
    if (picker === 'region') change({ ...value, region: id, school: '', major: '' });
    if (picker === 'school') change({ ...value, school: id, major: '' });
    if (picker === 'major') change({ ...value, major: id });
    if (picker === 'period') {
      if (id === 'custom') {
        setFrom(display(value.from || ''));
        setTo(display(value.to || ''));
        open('custom');
        return;
      }
      change({ ...value, period: id, from: '', to: '' });
    }
    close();
  }
  const period =
    value.from && value.to
      ? display(value.from) + ' – ' + display(value.to)
      : periods.find((p) => p.id === value.period)?.name || periods[0].name;
  function button(key: Picker, label: string) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={titles[key] + ', ' + label}
        onPress={() => open(key)}
        style={[
          s.row,
          {
            borderRadius: 10,
            borderWidth: 1,
            borderColor: selected[key] ? colors.green : colors.line,
            backgroundColor: selected[key] ? colors.mint : colors.white,
            paddingHorizontal: 11,
            minHeight: 44,
            flexGrow: 1,
            flexBasis: desktop ? (key === 'school' ? 235 : 160) : 'auto',
          },
        ]}
      >
        <Icon name={icons[key]} size={17} />
        <Text numberOfLines={2} style={[s.body, s.flex]}>
          {label}
        </Text>
        <Icon name="chevron-down" size={14} />
      </Pressable>
    );
  }
  const searchable = picker === 'region' || picker === 'major' || picker === 'school';
  const entries: { id: string; name: string; region?: string }[] = picker
    ? list().filter((r) => !searchable || fold(r.name + ' ' + r.id).includes(fold(q)))
    : [];
  const dismiss = () => {
    close();
    show(false);
  };
  const chips = (items: Record<string, string>, active: string, set: (id: string) => void) => (
    <View style={s.wrap}>
      {Object.entries(items).map(([id, name]) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityState={{ selected: id === active }}
          onPress={() => set(id)}
          style={{
            backgroundColor: active === id ? colors.green : colors.white,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: colors.line,
            paddingHorizontal: 11,
            minHeight: 44,
            justifyContent: 'center',
          }}
        >
          <Text style={[s.body, { color: active === id ? colors.white : colors.ink }]}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
  const count = [
    applied.region,
    applied.school,
    applied.period || applied.from,
    tab === 'users' && extra.role,
    tab === 'users' && extra.ascending,
    tab === 'posts' && extra.category,
    tab === 'posts' && extra.postType,
  ].filter(Boolean).length;
  return (
    <View style={{ gap: 6 }}>
      {!desktop ? (
        <View style={s.between}>
          {tab !== 'users' && tab !== 'overview' && (
            <Text numberOfLines={2} style={[s.muted, s.flex]}>
              {[school?.name || value.region || defaults.region, period].join(' · ')}
            </Text>
          )}
          <Action
            label={count ? 'Bộ lọc (' + count + ')' : 'Bộ lọc'}
            icon="options-outline"
            onPress={() => {
              setDraft(applied);
              setLocal(extra);
              show(true);
            }}
          />
        </View>
      ) : (
        <>
          <View style={s.wrap}>
            {button('region', value.region || defaults.region)}
            {button('school', school?.name || defaults.school)}
            {desktop && tab === 'users' && button('major', value.major || defaults.major)}
            {button('period', period)}
            {!!scopeQuery(value) && <Action label="Đặt lại" icon="refresh" onPress={() => change({})} />}
          </View>
          <Text style={s.muted}>
            {tab === 'users'
              ? 'Theo ngày đăng ký'
              : tab === 'reports'
                ? 'Theo người báo cáo và ngày gửi báo cáo'
                : tab === 'overview'
                  ? 'Theo ngày đăng ký, ngày gửi bài và ngày báo cáo'
                  : 'Theo trường của người đăng và ngày gửi bài'}{' '}
            · Giờ Việt Nam
          </Text>
        </>
      )}
      <Modal
        transparent
        visible={desktop ? !!picker : sheet}
        onRequestClose={picker ? close : dismiss}
        animationType={desktop ? 'fade' : 'slide'}
      >
        <KeyboardAvoidingView
          enabled={!desktop && Platform.OS === 'ios'}
          behavior="padding"
          style={desktop ? layout.overlay : { flex: 1, backgroundColor: '#102C2480', justifyContent: 'flex-end' }}
        >
          {!desktop && <Pressable accessible={false} style={{ flex: 1 }} onPress={dismiss} />}
          <View
            style={
              desktop
                ? [layout.dialog, { maxWidth: 510 }]
                : {
                    backgroundColor: colors.white,
                    borderTopLeftRadius: 22,
                    borderTopRightRadius: 22,
                    padding: 18,
                    paddingBottom: insets.bottom + 14,
                    maxHeight: '90%',
                    gap: 14,
                  }
            }
          >
            {!desktop && !picker ? (
              <>
                <View
                  style={{ width: 40, height: 4, borderRadius: 4, backgroundColor: colors.line, alignSelf: 'center' }}
                />
                <View style={s.between}>
                  <Text style={s.h2}>Bộ lọc</Text>
                  <Action label="Đóng" kind="text" onPress={dismiss} />
                </View>
                <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={s.stack}>
                  <Text style={s.bold}>Tỉnh thành</Text>
                  {button('region', value.region || defaults.region)}
                  <Text style={s.bold}>Trường</Text>
                  {button('school', school?.name || defaults.school)}
                  <Text style={s.bold}>
                    {tab === 'users'
                      ? 'Ngày đăng ký'
                      : tab === 'reports'
                        ? 'Ngày báo cáo'
                        : tab === 'overview'
                          ? 'Thời gian'
                          : 'Ngày gửi bài'}
                  </Text>
                  {chips(
                    Object.fromEntries(periods.map((p) => [p.id, p.id === 'custom' && value.from ? period : p.name])),
                    selected.period || '',
                    (id) => {
                      if (id === 'custom') {
                        setFrom(display(value.from || ''));
                        setTo(display(value.to || ''));
                        open('custom');
                      } else change({ ...value, period: id, from: '', to: '' });
                    },
                  )}
                  <Text style={s.muted}>Theo giờ Việt Nam</Text>
                  {tab === 'users' && (
                    <>
                      <Text style={s.bold}>Vai trò</Text>
                      {chips({ '': 'Tất cả', student: 'Sinh viên', admin: labels.admin }, local.role, (role) =>
                        setLocal({ ...local, role }),
                      )}
                    </>
                  )}
                  {tab === 'posts' && (
                    <>
                      <Text style={s.bold}>Danh mục</Text>
                      {chips(
                        { '': 'Tất cả', ...Object.fromEntries(categories.map((c) => [c, c])) },
                        local.category,
                        (category) => setLocal({ ...local, category }),
                      )}
                      <Text style={s.bold}>Hình thức</Text>
                      {chips({ '': 'Tất cả', ...listingLabels }, local.postType, (postType) =>
                        setLocal({ ...local, postType }),
                      )}
                    </>
                  )}
                  {tab === 'users' && (
                    <>
                      <Text style={s.bold}>Sắp xếp</Text>
                      {chips({ new: 'Mới nhất', old: 'Cũ nhất' }, local.ascending ? 'old' : 'new', (id) =>
                        setLocal({ ...local, ascending: id === 'old' }),
                      )}
                    </>
                  )}
                </ScrollView>
                <View style={s.row}>
                  <View style={s.flex}>
                    <Action
                      label="Đặt lại"
                      onPress={() => {
                        setDraft({});
                        setLocal(empty);
                      }}
                    />
                  </View>
                  <View style={s.flex}>
                    <Action
                      label="Áp dụng"
                      kind="strong"
                      onPress={() => {
                        apply(draft);
                        if (tab === 'users' || tab === 'posts') applyExtra(local);
                        dismiss();
                      }}
                    />
                  </View>
                </View>
              </>
            ) : (
              <>
                <View style={s.between}>
                  <Text style={s.h2}>{picker && titles[picker]}</Text>
                  <Action label={desktop ? 'Đóng' : 'Quay lại'} onPress={close} />
                </View>
                {picker === 'custom' ? (
                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    style={{ flexShrink: 1 }}
                    contentContainerStyle={s.stack}
                  >
                    <Field label="Từ ngày (DD/MM/YYYY)" value={from} onChange={setFrom} />
                    <Field label="Đến ngày (DD/MM/YYYY)" value={to} onChange={setTo} />
                    {!!from && !!to && (!start || !end || start > end) && (
                      <Text style={{ color: colors.red }}>
                        Nhập ngày hợp lệ theo DD/MM/YYYY. Ngày kết thúc phải từ ngày bắt đầu trở đi.
                      </Text>
                    )}
                    <Action
                      label={desktop ? 'Áp dụng' : 'Chọn khoảng ngày'}
                      kind="strong"
                      disabled={!start || !end || start > end}
                      onPress={() => {
                        change({ ...value, period: '', from: start, to: end });
                        close();
                      }}
                    />
                  </ScrollView>
                ) : (
                  <>
                    {searchable && (
                      <Search value={q} onChange={search} placeholder={'Tìm ' + titles[picker].toLowerCase() + '...'} />
                    )}
                    {(picker === 'school' || picker === 'major') && options.error && (
                      <Action label="Tải lại danh mục" onPress={retry} />
                    )}
                    <FlatList
                      key={picker}
                      style={{ flexShrink: 1 }}
                      keyboardShouldPersistTaps="handled"
                      data={entries}
                      keyExtractor={(item) => item.id}
                      ListEmptyComponent={<Text style={s.muted}>Không tìm thấy kết quả.</Text>}
                      renderItem={({ item }) => {
                        const active = !!picker && item.id === (selected[picker] || '');
                        return (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={item.name}
                            accessibilityState={{ selected: active }}
                            onPress={() => choose(item.id)}
                            style={[layout.tableRow, { minHeight: 46 }, active && layout.selected]}
                          >
                            <View style={s.flex}>
                              <Text style={s.body}>{item.name}</Text>
                              {!!item.region && <Text style={s.muted}>{item.region}</Text>}
                            </View>
                            {active && <Icon name="checkmark" />}
                          </Pressable>
                        );
                      }}
                    />
                  </>
                )}
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
