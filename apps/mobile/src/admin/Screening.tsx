// Hiển thị kết quả kiểm duyệt AI, cấu hình chính sách và yêu cầu quét lại.
import { ListEnd, useFeed } from './InfiniteList';
import type { Confirm } from './navigation';
import { useState } from 'react';
import { ScrollView, Switch, View, Pressable, useWindowDimensions } from 'react-native';
import { Text } from '../components/Typography';
import { useData, useDebounced } from './data';
import { type Api, type Page, type Post, dateTime } from './models';
import { Action, Icon, Cover, colors, Empty, Field, MetricGrid, Panel, Pill, Search, s } from './ui';
import { heading, keyValue, renderResult } from './screenParts';
import { layout } from './layout';

const weights = {
  content: 'Nội dung',
  duplicate: 'Trùng lặp',
  fraud: 'Trang lặp hoặc ít chữ',
  quality: 'Chất lượng',
  history: 'Lịch sử',
  mismatch: 'Sai tiêu đề hoặc môn',
};
const limits = {
  similar: 'Nghi trùng (%)',
  verySimilar: 'Rất giống (%)',
};
export const modes = { off: 'Đã tắt quét AI', manual: 'Duyệt thủ công', auto: 'Tự duyệt' };
type Mode = keyof typeof modes;
type Scores = Record<keyof typeof weights, number>;
type Settings = Record<keyof typeof limits, number> & { mode: Mode; weights: Scores };
export type Policy = { version: number; settings: Settings; initial: Settings; ready: boolean };
export type Job = {
  reviewOnly?: boolean;
  state: string;
  sampled: boolean;
  auto: boolean;
  priority: number;
  configVersion: number;
  result?: { score?: number; valid?: number; duplicate?: number; error?: boolean; match?: string; reasons: string[]; scores?: Scores };
};
type Queue = Page<
  Pick<Post, 'type' | 'cover' | 'category'> & {
    pdfPageCount?: number;
    id: string;
    title: string;
    name: string;
    status: string;
    job?: Job;
    updatedAt: string;
  }
> & { mode: Mode; counts: { total: number; auto: number; pending: number; high: number } };
type Props = { api: Api; version: number; update: () => void; desktop: boolean };
const choices = (values: Record<string, string>) => Object.entries(values).map(([key, label]) => ({ key, label }));
function verdict(job?: Job) {
  if (!job) return 'Chưa quét';
  if (job.auto) return 'AI đã duyệt';
  if (job.state === 'running') return 'Đang quét';
  if (job.sampled) return 'Đề xuất duyệt';
  if (!job.result) return job.state === 'queued' ? 'Chờ quét' : 'Đã đóng';
  return ['Đề xuất duyệt', 'Cần kiểm tra', 'Ưu tiên cao', 'Tạm giữ'][job.priority];
}
function riskColor(job?: Job) {
  if (!job?.result) return { bg: colors.bg, fg: colors.muted };
  if (job.priority === 2) return { bg: '#ffedd5', fg: '#a33c06' };
  if (job.priority >= 3) return { bg: colors.pink, fg: colors.red };
  if (job.priority === 1 || job.sampled) return { bg: colors.pale, fg: '#895100' };
  return { bg: colors.tint, fg: colors.primary };
}
function explanation(job?: Job) {
  if (job?.sampled) return 'Chờ đánh giá lại theo ngưỡng mới.';
  if (job?.priority === 0 && job.result && !job.auto)
    return job.reviewOnly ? 'Bài mẫu hoặc lượt quét cũ · chờ xác nhận.' : 'Lượt quét chỉ đề xuất, chưa tự duyệt.';
  return job?.result?.reasons[0] || verdict(job);
}
const scanningQueue = (data: Queue) =>
  data.mode !== 'off' && data.rows.some((row) => row.job?.state === 'queued' || row.job?.state === 'running');

export function Screening({
  controls, scope, confirm,
  api,
  version,
  update,
  desktop,
  open,
  hidden,
}: PolicyProps & { controls: React.ReactNode; scope:string; hidden: boolean; open: (id: string) => void }) {
  const { width } = useWindowDimensions();
  const wide = desktop && width >= 1080;
  const [filter, setFilter] = useState('pending'),
    [q, search] = useState('');
  const debounced = useDebounced(q);
  const data = useFeed<Queue>(
    api,
    hidden ? '' : '/admin/screening?filter=' + filter + '&q=' + encodeURIComponent(debounced)+'&'+scope,
    version,
    scanningQueue,
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const rows = data.data?.rows || [];
  const ids = rows.filter((row) => row.status === 'pending' && !row.job).slice(0,10).map((row) => row.id);
  async function scan() {
    setBusy(true);
    try {
      const result = await api<{ queued: number }>('/admin/screening/batch', 'POST', { ids });
      setMessage('Đã đưa ' + result.queued + ' bài vào hàng đợi.');
      update();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const mode = data.data?.mode;
  function changeMode(enabled: boolean) {
    if (!mode || mode === 'off' || enabled === (mode === 'auto')) return;
    confirm({
      title: enabled ? 'Bật tự động duyệt?' : 'Tắt tự động duyệt?',
      description: enabled
        ? 'Bài từ 0–19 điểm đủ điều kiện và không có cảnh báo, kể cả bài cũ đang chờ, có thể được xuất bản và cộng EduPoints ngay.'
        : 'AI vẫn quét và chấm điểm. Quản trị viên sẽ quyết định duyệt từng bài.',
      label: enabled ? 'Bật tự duyệt' : 'Tắt tự duyệt',
      action: async () => {
        const policy = await api<Policy>('/admin/screening/config');
        try {
          if (policy.settings.mode !== mode) {
            throw new Error('Chế độ kiểm duyệt đã thay đổi. Vui lòng kiểm tra lại.');
          }
          await api('/admin/screening/config', 'POST', {
            version: policy.version,
            settings: { ...policy.settings, mode: enabled ? 'auto' : 'manual' },
          });
        } finally {
          update();
        }
      },
    });
  }
  const autoSwitch = (
    <View style={[s.row, { minHeight: 44, gap: 7 }]}>
      <Text style={[s.bold, !desktop && { fontSize: 13 }]}>{desktop ? 'Tự động duyệt' : 'Tự duyệt'}</Text>
      <Switch accessibilityLabel="Tự động duyệt" value={mode === 'auto'}
        disabled={busy || !mode || mode === 'off'} onValueChange={changeMode}
        trackColor={{ true: colors.primary, false: colors.railHover }} />
    </View>
  );
  const refresh = <Action label="Cập nhật" kind="strong" icon="refresh" onPress={update} />;
  return (
    <>
      {heading(
        'Kiểm duyệt AI',
        !desktop ? undefined : data.data?.mode === 'auto'
          ? 'Bài 0–19 điểm không có cảnh báo sẽ tự duyệt, kể cả khi quét lại.'
          : 'Ưu tiên bài có rủi ro cao. Chế độ hiện tại cần admin xác nhận.',
        desktop ? refresh : autoSwitch,
      )}
      {controls}
      {data.data && (
        <MetricGrid
          wide={desktop}
          highlight={filter === 'auto' ? 1 : filter === 'high' ? 3 : filter === 'history' ? 0 : 2}
          items={[
            { title: 'Tổng bài gửi', value: data.data.counts.total, icon: 'file-tray-outline' },
            { title: 'AI tự duyệt', value: data.data.counts.auto, icon: 'checkmark-circle-outline' },
            { title: 'Chờ kiểm tra', value: data.data.counts.pending, icon: 'time-outline' },
            { title: 'Rủi ro cao', value: data.data.counts.high, icon: 'warning-outline' },
          ]}
        />
      )}
      <Panel>
        <ScrollView horizontal={!desktop} scrollEnabled={!desktop} showsHorizontalScrollIndicator={false} style={{flexGrow:0}} contentContainerStyle={[desktop?s.wrap:s.row, { borderBottomWidth: 1, borderColor: colors.line }]}>
          {choices({
            pending: 'Cần xử lý',
            recommended: 'Đề xuất duyệt',
            high: 'Rủi ro cao',
            auto: 'AI đã duyệt',
            history: 'Lịch sử',
          }).map(({ key, label }) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: key === filter }}
              onPress={() => {
                setFilter(key);
                setMessage('');
              }}
              style={{
                paddingHorizontal: 7,
                paddingVertical: 10,
                borderBottomWidth: 3,
                borderColor: filter === key ? colors.accent : 'transparent',
              }}
            >
              <Text style={[s.bold, { fontSize: 13, color: filter === key ? colors.primary : colors.muted }]}>
                {label}{data.data && key !== 'history' && key !== 'recommended'
                  ? '  ' + (key === 'high' ? data.data.counts.high : key === 'auto' ? data.data.counts.auto : data.data.counts.pending)
                  : ''}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={s.row}>
          <View style={s.flex}>
            <Search value={q} onChange={search} placeholder="Tìm bài hoặc người đăng" />
          </View>
          {desktop ? autoSwitch : refresh}
        </View>
        {renderResult(
          data,
          (d) => (
            <>
              {message !== '' && <Text style={s.body}>{message}</Text>}
              {d.mode === 'off' && <Text style={s.body}>Đang tạm dừng. Bật quét AI trong Cấu hình AI để quét.</Text>}
              {ids.length > 0 && (
                <Action
                  label={'Quét ' + ids.length + ' bài chưa quét'}
                  kind="strong"
                  disabled={busy || d.mode === 'off'}
                  onPress={scan}
                />
              )}
              {!d.rows.length && <Empty label="Không có bài phù hợp." />}
              {d.rows.length > 0 && wide && (
                <View style={layout.tableHeading}>
                  <Text style={[s.label, { flex: 2 }]}>Tài liệu</Text>
                  <Text style={[s.label, { flex: 1 }]}>Người đăng</Text>
                  <Text style={[s.label, { flex: 1.6 }]}>Kết quả kiểm tra</Text>
                  <Text style={[s.label, { width: 150 }]}>Rủi ro / 100</Text>
                  <Text style={[s.label, { width: 72 }]}>Thao tác</Text>
                </View>
              )}
              {d.rows.map((row) => {
                const { fg, bg } = riskColor(row.job);
                const score = row.job?.result?.score;
                const risk = (
                  <View
                    style={{
                      alignSelf: 'flex-start',
                      backgroundColor: bg,
                      borderRadius: 18,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                    }}
                  >
                    <Text style={{ color: fg, fontWeight: '700', fontSize: 12 }}>
                      {score != null ? score + (desktop?' · ':'/100 · ') : ''}
                      {verdict(row.job)}
                    </Text>
                  </View>
                );
                const action = (
                  <Action
                    label="Xem"
                    kind={row.job && row.job.priority >= 2 ? 'strong' : 'plain'}
                    onPress={() => open(row.id)}
                  />
                );
                if(!desktop) return <Pressable accessibilityRole="button" accessibilityLabel={'Xem '+row.title} key={row.id} onPress={()=>open(row.id)} style={[layout.mobileRow,s.row,{borderColor:colors.line}]}>
                  <Cover post={row} card/>
                  <View style={[s.flex,{gap:4}]}>
                    <Text documentTitle style={s.bold}>{row.title}</Text><Text style={s.muted}>{row.name} · {dateTime(row.updatedAt).split(' ').pop()}</Text>
                    {risk}
                    <Text style={s.muted} numberOfLines={2}>{row.status==='pending'?explanation(row.job):row.job?.result?.reasons[0]||'Đã xử lý'}</Text>
                    {row.status!=='pending'&&<View style={s.row}><Pill value={row.status}/></View>}
                    <Text style={[s.bold,{color:colors.primary,alignSelf:'flex-end'}]}>Xem chi tiết →</Text>
                  </View>
                </Pressable>;
                return (
                  <View key={row.id} style={[layout.tableRow, !wide && layout.mobileRow]}>
                    <View style={[s.row, wide && { flex: 2 }]}>
                      <Cover post={row} />
                      <View style={s.flex}>
                        <Text documentTitle numberOfLines={2} style={s.bold}>
                          {row.title}
                        </Text>
                        <Text style={s.muted}>
                          {row.type === 'digital'
                            ? 'PDF' + (row.pdfPageCount ? ' · ' + row.pdfPageCount + ' trang' : '')
                            : row.category || 'Bản in'}
                        </Text>
                        {!wide && (
                          <Text style={s.muted}>
                            {row.name} · {dateTime(row.updatedAt)}
                          </Text>
                        )}
                      </View>
                    </View>
                    {wide && (
                      <View style={s.flex}>
                        <Text style={s.body}>{row.name || '—'}</Text>
                        <Text style={s.muted}>{dateTime(row.updatedAt).split(' ').pop()}</Text>
                      </View>
                    )}
                    <View style={wide && { flex: 1.6 }}>
                      <Text style={s.body} numberOfLines={2}>
                        {row.status === 'pending' ? explanation(row.job) : row.job?.result?.reasons[0] || 'Đã xử lý'}
                      </Text>
                      {row.status !== 'pending' && (
                        <View style={{ alignSelf: 'flex-start' }}>
                          <Pill value={row.status} />
                        </View>
                      )}
                    </View>
                    {wide ? (
                      <>
                        <View style={{ width: 150 }}>{risk}</View>
                        <View style={{ width: 72 }}>{action}</View>
                      </>
                    ) : (
                      <View style={s.between}>
                        {risk}
                        {action}
                      </View>
                    )}
                  </View>
                );
              })}
              <ListEnd feed={data} />
            </>
          ),
          update,
        )}
      </Panel>
    </>
  );
}
export function Evidence({ item, retry, preview }: { item: Post; retry: () => void; preview: (item: Post) => void }) {
  const job = item.job,
    result = job?.result;
  const { fg, bg } = riskColor(job);
  return (
    <Panel
      title={verdict(job)}
      subtitle={result ? 'Rủi ro · ' + (result.score ?? '—') + '/100 · Cấu hình v' + job?.configVersion : undefined}
    >
      {result?.score != null && (
        <View style={{ height: 7, borderRadius: 5, backgroundColor: bg, overflow: 'hidden' }}>
          <View style={{ height: 7, width: (result.score + '%') as `${number}%`, backgroundColor: fg }} />
        </View>
      )}
      {job && result && (
        <View style={[layout.reference, { backgroundColor: bg }]}>
          <Text style={[s.bold, { color: fg }]}>
            {job.auto ? 'Hệ thống đã tự duyệt bài này.'
              : result.error ? 'Quét chưa hoàn tất. Cần quản trị viên xác minh.'
              : job.sampled ? explanation(job)
              : job.priority === 0 ? explanation(job)
              : result.score != null && result.score < 20 ? 'Dưới 20 điểm nhưng có cảnh báo nên cần kiểm tra thủ công.'
              : job.priority === 3 ? 'Tạm giữ để xác minh trước khi xuất bản.'
              : job.priority === 2 ? 'Ưu tiên kiểm tra các rủi ro sau.'
              : 'Cần quản trị viên kiểm tra.'}
          </Text>
          {result.reasons.map((reason, j) => (
            <View key={j} style={s.row}>
              <Icon name={job.priority ? 'alert-circle-outline' : 'checkmark-circle-outline'} color={fg} />
              <Text style={[s.body, s.flex]}>{reason}</Text>
            </View>
          ))}
        </View>
      )}
      {result?.duplicate != null && keyValue(item.type === 'digital' ? 'Độ tương đồng tài liệu' : 'Độ tương đồng tiêu đề', result.duplicate + '%')}
      {result?.valid != null && keyValue('Trang chữ đủ điều kiện sơ bộ', String(result.valid))}
      {result?.scores && (
        <View style={{ gap: 8 }}>
          <Text style={s.bold}>Rủi ro theo tiêu chí</Text>
          <Text style={s.muted}>Mỗi tiêu chí có thang điểm 0–100. Điểm tổng được tính theo trọng số. Cảnh báo riêng có thể chặn tự duyệt.</Text>
          {choices(weights)
            .filter((k) => item.type === 'digital' || k.key !== 'fraud')
            .map((k) => {
              const value = result.scores![k.key as keyof Scores];
              return (
                <View key={k.key} style={s.row}>
                  <Text style={[s.muted, { flex: 1.5 }]}>{k.label}</Text>
                  <View style={{ flex: 1, height: 6, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden' }}>
                    <View style={{ height: 6, width: `${value}%`, backgroundColor: value >= 80 ? colors.red : value >= 50 ? '#b75a06' : colors.primary }} />
                  </View>
                  <Text style={[s.bold, { width: 32, textAlign: 'right' }]}>{value}</Text>
                </View>
              );
            })}
        </View>
      )}
      {item.match && (
        <View style={s.stack}>
          <Text documentTitle style={s.bold}>
            Đối chiếu · {item.match.title} ({result?.duplicate}%)
          </Text>
          <Text style={s.muted}>
            {item.match.owner?.name} · {item.match.subject}
          </Text>
          {item.match.fileName && <Action label="Mở tệp đối chiếu" onPress={() => preview(item.match!)} />}
        </View>
      )}
      {item.status === 'pending' && !['queued', 'running'].includes(job?.state || '') && (
        <Action label={job ? 'Quét lại' : 'Đưa vào hàng đợi quét'} onPress={retry} />
      )}
    </Panel>
  );
}
type PolicyProps = Props & { confirm: (decision: Confirm) => void };
export function PolicyScreen(props: PolicyProps) {
  const result = useData<Policy>(props.api, '/admin/screening/config', props.version);
  return renderResult(result, (data) => <Editor {...props} data={data} />, props.update);
}
function Editor({ api, data, update, desktop, confirm }: PolicyProps & { data: Policy }) {
  const [v, set] = useState(data.settings),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [advanced, expand] = useState(false);
  const dirty = JSON.stringify(v) !== JSON.stringify(data.settings);
  const total = Object.values(v.weights).reduce((x, y) => x + y, 0);
  async function persist() {
    setBusy(true);
    try {
      await api('/admin/screening/config', 'POST', { version: data.version, settings: v });
      update();
    } finally {
      setBusy(false);
    }
  }
  function save() {
    setError('');
    if (v.mode === 'auto' && data.settings.mode !== 'auto') {
      confirm({
        title: 'Bật tự động duyệt?',
        description: 'Hệ thống sẽ xét cả bài cũ đang chờ. Bài đủ điều kiện có thể được xuất bản và cộng EduPoints cho người đăng ngay sau khi lưu.',
        label: 'Bật và lưu',
        action: persist,
      });
    } else {
      void persist().catch((e: Error) => setError(e.message));
    }
  }
  const fields = (group: typeof weights | typeof limits, isWeight: boolean) =>
    choices(group).map(({ key, label }) => {
      const n = isWeight ? v.weights[key as keyof Scores] : v[key as keyof typeof limits];
      return (
        <Field
          key={key}
          label={label}
          value={Number.isNaN(n) ? '' : String(n)}
          onChange={(raw) => {
            if (!/^\d{0,3}$/.test(raw)) return;
            const value = raw ? Number(raw) : NaN;
            set(isWeight ? { ...v, weights: { ...v.weights, [key]: value } } : { ...v, [key]: value });
          }}
        />
      );
    });
  const invalid =
    total !== 100 ||
    !Number.isFinite(v.similar) ||
    !Number.isFinite(v.verySimilar) ||
    v.similar >= v.verySimilar ||
    v.verySimilar > 100;
  const descriptions: ScoresText = {
    content: 'Gemini xác định nội dung có phù hợp để học tập.',
    duplicate: 'So sánh tệp và nội dung PDF hoặc tên sách đang bán của cùng người đăng.',
    fraud: 'Đánh dấu trang trùng, trang trắng hoặc bản quét cần xem lại. Chỉ áp dụng với PDF.',
    quality: 'Kiểm tra độ rõ của ảnh bìa hoặc khả năng đọc tài liệu.',
    history: 'Đối chiếu các bài từng bị gỡ của người đăng.',
    mismatch: 'Đối chiếu tiêu đề và môn học với nội dung tài liệu hoặc ảnh bìa.',
  };
  return (
    <>
      {heading(
        'Cấu hình AI',
        dirty ? 'Có thay đổi chưa lưu.' : 'Cấu hình đang áp dụng · Phiên bản ' + data.version,
        <Action
          label={busy ? 'Đang lưu…' : 'Lưu thay đổi'}
          disabled={busy || !dirty || invalid}
          kind="strong"
          onPress={save}
        />,
      )}
      {!!error && <Text style={{ color: colors.red }}>{error}</Text>}
      {!data.ready && (
        <Text style={[s.body, { color: '#8a5106', backgroundColor: colors.pale, padding: 12, borderRadius: 10 }]}>
          Chưa cấu hình khóa Gemini. Bài cần phân tích bằng Gemini sẽ chuyển cho quản trị viên.
        </Text>
      )}
      <View style={[layout.split, desktop && layout.splitRow]}>
        <View style={desktop && { flex: 1.1 }}>
          <Panel title="Quy tắc phân loại">
            <View style={[s.row, { padding: 14, backgroundColor: colors.tint, borderRadius: 12 }]}>
              <Icon name="shield-checkmark-outline" size={26} />
              <View style={s.flex}>
                <Text style={s.bold}>Tự động duyệt</Text>
                <Text style={s.muted}>
                  {v.mode === 'auto'
                    ? 'Áp dụng cả khi quét lại và với đề xuất cũ đủ điều kiện.'
                    : 'Quản trị viên quyết định duyệt từng bài.'}
                </Text>
              </View>
              <Switch
                accessibilityLabel="Tự động duyệt"
                value={v.mode === 'auto'}
                disabled={busy}
                trackColor={{ true: colors.primary, false: colors.railHover }}
                onValueChange={(on) => set({ ...v, mode: on ? 'auto' : 'manual' })}
              />
            </View>
            {['0–19', '20–49', '50–79', '80–100'].map((range, i) => (
              <View key={range} style={[layout.priority, { paddingVertical: 15 }]}>
                <View
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 6,
                    backgroundColor: [colors.primary, '#d99b15', '#e76c0e', colors.red][i],
                  }}
                />
                <Text style={[s.body, { flex: 1 }]}>{range} điểm</Text>
                <Text style={[s.bold, { flex: 1.65 }]}>
                  {
                    [
                      v.mode === 'auto' ? 'Tự duyệt nếu không có cảnh báo' : 'Đề xuất duyệt',
                      'Admin kiểm tra',
                      'Ưu tiên xử lý',
                      'Tạm giữ bài đăng',
                    ][i]
                  }
                </Text>
              </View>
            ))}
            <Text style={s.muted}>
              Điểm càng cao, rủi ro càng lớn. Bài có cảnh báo, thiếu dữ liệu hoặc gặp lỗi luôn cần kiểm tra.
            </Text>
            <View style={s.between}>
              <View style={s.flex}>
                <Text style={s.bold}>Quét AI</Text>
                <Text style={s.muted}>Tắt để dừng nhận lượt quét mới và tắt tự động duyệt.</Text>
              </View>
              <Switch
                accessibilityLabel="Quét AI"
                value={v.mode !== 'off'}
                disabled={busy}
                trackColor={{ true: colors.primary, false: colors.railHover }}
                onValueChange={(on) => set({ ...v, mode: on ? 'manual' : 'off' })}
              />
            </View>
          </Panel>
        </View>
        <View style={desktop && s.flex}>
          <Panel title="Tiêu chí kiểm tra" subtitle="Gemini và quy tắc của EduShare cùng tính điểm rủi ro.">
            {(Object.keys(weights) as (keyof Scores)[]).map((key) => (
              <View key={key} style={layout.priority}>
                <View style={s.flex}>
                  <Text style={s.bold}>{weights[key]}</Text>
                  <Text style={s.muted}>{descriptions[key]}</Text>
                </View>
                {desktop && <View style={[layout.progressTrack, {width: '23%'}]}>
                  <View style={[layout.progressBar, {width: `${Math.max(0, Math.min(100, v.weights[key] || 0))}%`}]} />
                </View>}
                <Text style={[s.bold, {color: colors.ink, minWidth: 44, textAlign: 'right'}]}>{v.weights[key] || 0}%</Text>
              </View>
            ))}
            <Text style={s.muted}>
              Sách và tài liệu photo chỉ tính 5 tiêu chí. Hệ thống phân bổ lại trọng số khi bỏ kiểm tra trang.
            </Text>
          </Panel>
        </View>
      </View>
      <Action
        label={advanced ? 'Thu gọn tùy chỉnh' : 'Tùy chỉnh trọng số và ngưỡng trùng lặp'}
        icon="options-outline"
        onPress={() => expand(!advanced)}
      />
      {advanced && (
        <Panel title={'Tổng trọng số · ' + (total || 0) + '%'}>
          {fields(weights, true)}
          {fields(limits, false)}
          {invalid && (
            <Text style={{ color: colors.red }}>
              Tổng trọng số phải bằng 100%. Ngưỡng nghi trùng phải thấp hơn ngưỡng rất giống và cả hai không vượt quá
              100%.
            </Text>
          )}
          <View style={s.wrap}>
            <Action label="Mặc định" onPress={() => set({ ...data.initial, mode: v.mode })} />
            <Action label="Hủy thay đổi" onPress={() => set(data.settings)} />
          </View>
        </Panel>
      )}
      {error !== '' && <Action label="Tải lại" onPress={update} />}
    </>
  );
}
type ScoresText = Record<keyof Scores, string>;
