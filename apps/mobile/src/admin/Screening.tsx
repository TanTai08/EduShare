import { useState } from 'react';
import { Text, View, Pressable, useWindowDimensions } from 'react-native';
import { useData, useDebounced } from './data';
import { type Api, type Page, type Post, dateTime } from './models';
import { Action, Choices, Cover, colors, Empty, Field, MetricGrid, Pagination, Panel, Pill, Search, s } from './ui';
import { heading, keyValue, renderResult } from './screenParts';
import { layout } from './layout';

const weights = {
  content: 'Nội dung',
  duplicate: 'Trùng lặp',
  fraud: 'Gian lận điểm',
  quality: 'Chất lượng',
  history: 'Lịch sử',
  mismatch: 'Sai tiêu đề hoặc môn',
};
const limits = {
  similar: 'Nghi trùng (%)',
  verySimilar: 'Rất giống (%)',
};
const modes = { off: 'Tạm dừng', shadow: 'Thử nghiệm', auto: 'Tự duyệt' };
type Mode = keyof typeof modes;
type Scores = Record<keyof typeof weights, number>;
type Settings = Record<keyof typeof limits, number> & { mode: Mode; weights: Scores };
type Policy = { version: number; settings: Settings; initial: Settings; ready: boolean };
export type Job = {
  reviewOnly?: boolean;
  state: string;
  sampled: boolean;
  auto: boolean;
  priority: number;
  configVersion: number;
  result?: { score?: number; valid?: number; duplicate: number; match?: string; reasons: string[]; scores?: Scores };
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
  return { bg: colors.mint, fg: colors.green };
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
  api,
  version,
  update,
  desktop,
  open,
  hidden,
}: Props & { hidden: boolean; open: (id: string) => void }) {
  const { width } = useWindowDimensions();
  const wide = desktop && width >= 1080;
  const [filter, setFilter] = useState('pending'),
    [page, setPage] = useState(1),
    [q, search] = useState('');
  const debounced = useDebounced(q);
  const data = useData<Queue>(
    api,
    hidden ? '' : '/admin/screening?filter=' + filter + '&page=' + page + '&q=' + encodeURIComponent(debounced),
    version,
    scanningQueue,
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const rows = data.data?.rows || [];
  const ids = rows.filter((row) => row.status === 'pending' && !row.job).map((row) => row.id);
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
  return (
    <>
      {heading(
        'Kiểm duyệt AI',
        data.data?.mode === 'auto'
          ? 'Bài 0–19 điểm không có cảnh báo sẽ tự duyệt, kể cả khi quét lại.'
          : 'Ưu tiên bài có rủi ro cao. Chế độ hiện tại cần admin xác nhận.',
        <Action label="Cập nhật" icon="refresh" onPress={update} />,
      )}
      {data.data && (
        <MetricGrid
          wide={desktop}
          highlight={1}
          items={[
            { title: 'Tổng bài gửi', value: data.data.counts.total, icon: 'file-tray-outline' },
            { title: 'AI tự duyệt', value: data.data.counts.auto, icon: 'checkmark-circle-outline' },
            { title: 'Chờ kiểm tra', value: data.data.counts.pending, icon: 'time-outline' },
            { title: 'Rủi ro cao', value: data.data.counts.high, icon: 'warning-outline' },
          ]}
        />
      )}
      <Panel>
        <View style={[s.wrap, { borderBottomWidth: 1, borderColor: colors.line }]}>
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
                setPage(1);
                setMessage('');
              }}
              style={{
                paddingHorizontal: 7,
                paddingVertical: 10,
                borderBottomWidth: 3,
                borderColor: filter === key ? colors.green : 'transparent',
              }}
            >
              <Text style={[s.bold, { fontSize: 13, color: filter === key ? colors.green : colors.muted }]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={desktop ? s.between : s.stack}>
          <View style={desktop && { flex: 1, maxWidth: 450 }}>
            <Search
              value={q}
              onChange={(v) => {
                search(v);
                setPage(1);
              }}
              placeholder="Tìm bài hoặc người đăng"
            />
          </View>
          {data.data && (
            <Text style={s.muted}>
              Chế độ · <Text style={s.bold}>{modes[data.data.mode]}</Text>
            </Text>
          )}
        </View>
        {renderResult(
          data,
          (d) => (
            <>
              {message !== '' && <Text style={s.body}>{message}</Text>}
              {d.mode === 'off' && <Text style={s.body}>Đang tạm dừng. Bật Thử nghiệm trong Cấu hình AI để quét.</Text>}
              {ids.length > 0 && (
                <Action
                  label={'Quét ' + ids.length + ' bài chưa quét trên trang này'}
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
                      {score != null ? score + ' · ' : ''}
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
                return (
                  <View key={row.id} style={[layout.tableRow, !wide && layout.mobileRow]}>
                    <View style={[s.row, wide && { flex: 2 }]}>
                      <Cover post={row} />
                      <View style={s.flex}>
                        <Text numberOfLines={2} style={s.bold}>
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
              <Pagination page={page} go={setPage} total={d.total} limit={10} />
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
      {item.status === 'pending' && job?.result && job.priority === 0 && (
        <Text style={[s.bold, { color: fg }]}>{explanation(job)}</Text>
      )}
      {result?.reasons.map((reason, j) => (
        <Text key={j} style={s.body}>
          {reason}
        </Text>
      ))}
      {result?.valid != null && keyValue('Trang chữ đủ điều kiện sơ bộ', String(result.valid))}
      {result?.scores && (
        <View style={{ gap: 8 }}>
          {choices(weights)
            .filter((k) => item.type === 'digital' || k.key !== 'fraud')
            .map((k) => {
              const value = result.scores![k.key as keyof Scores];
              return (
                <View key={k.key} style={s.row}>
                  <Text style={[s.muted, { flex: 1.5 }]}>{k.label}</Text>
                  <View style={{ flex: 1, height: 6, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden' }}>
                    <View style={{ height: 6, width: `${value}%`, backgroundColor: colors.green }} />
                  </View>
                  <Text style={[s.bold, { width: 32, textAlign: 'right' }]}>{value}</Text>
                </View>
              );
            })}
        </View>
      )}
      {item.match && (
        <View style={s.stack}>
          <Text style={s.bold}>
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
export function PolicyScreen(props: Props) {
  const result = useData<Policy>(props.api, '/admin/screening/config', props.version);
  return renderResult(result, (data) => <Editor {...props} data={data} />, props.update);
}
function Editor({ api, data, update, desktop }: Props & { data: Policy }) {
  const [v, set] = useState(data.settings),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const total = Object.values(v.weights).reduce((x, y) => x + y, 0);
  async function save() {
    setBusy(true);
    try {
      await api('/admin/screening/config', 'POST', { version: data.version, settings: v });
      update();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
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
  return (
    <>
      {heading(
        'Cấu hình AI',
        'Phiên bản ' +
          data.version +
          ' · ' +
          (data.ready ? 'Đã cấu hình khóa Gemini' : 'Thiếu GEMINI_API_KEY, cần admin duyệt thủ công'),
      )}
      <Panel title="Chế độ kiểm duyệt">
        <Choices options={choices(modes)} selected={v.mode} choose={(mode) => set({ ...v, mode: mode as Mode })} />
        <Text style={s.body}>
          Thử nghiệm chỉ ghi đề xuất. Tự duyệt áp dụng cho bài mới, bài quét lại và cả đề xuất cũ còn hợp lệ. Bài được
          duyệt có thể nhận điểm. Bài mẫu, bài lỗi hoặc có cảnh báo cần admin kiểm tra.
        </Text>
      </Panel>
      <View style={[layout.split, desktop && layout.splitRow]}>
        <View style={desktop && s.flex}>
          <Panel title="Phân cấp rủi ro">
            {[
              '0–19 · Tự duyệt khi không có cảnh báo',
              '20–49 · Admin kiểm tra',
              '50–79 · Ưu tiên xử lý',
              '80–100 · Tạm giữ',
            ].map((label, priority) => (
              <Text key={label} style={[s.bold, { color: [colors.green, '#855d09', '#a33c06', colors.red][priority] }]}>
                {label}
              </Text>
            ))}
            {fields(limits, false)}
          </Panel>
        </View>
        <View style={desktop && s.flex}>
          <Panel
            title={'Trọng số · ' + (total || 0) + '%'}
            subtitle="Bản in bỏ tiêu chí gian lận trang và chuẩn hóa các trọng số còn lại."
          >
            {fields(weights, true)}
          </Panel>
        </View>
      </View>
      {!!error && <Text style={{ color: '#a32828' }}>{error}</Text>}
      <View style={s.wrap}>
        <Action label="Tải lại" onPress={update} />
        <Action label="Mặc định" onPress={() => set(data.initial)} />
        <Action label="Lưu cấu hình" disabled={busy || total !== 100} kind="strong" onPress={save} />
      </View>
    </>
  );
}
