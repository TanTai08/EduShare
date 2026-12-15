import { useState } from 'react';
import { Text, View } from 'react-native';
import { type Api, type Page, dateTime, number } from './models';
import { Action, Choices, Empty, Field, MetricGrid, Pagination, Panel, Search, s } from './ui';
import { layout } from './layout';
import { heading, keyValue, renderResult } from './screenParts';
import { useData, useDebounced } from './data';
import { exportList } from './exportCsv';

type Deal = {
  id: string;
  title: string;
  sellerName: string;
  buyerName: string;
  status: string;
  price: number;
  type: string;
  location: string;
  time: string;
  createdAt: string;
  qrVerifiedAt?: string;
  disputed: boolean;
  cancellationReason?: string;
};
type Entry = {
  id: string;
  user: string;
  name: string;
  key: string;
  amount: number;
  balanceAfter?: number;
  createdAt: string;
  reason: string;
};
type Detail = {
  deal: Partial<Deal>;
  entries: Entry[];
  reports: { reason: string; status: string }[];
  history: { note: string; name: string; createdAt: string; action: string }[];
  open: boolean;
  version: number;
};
type Props = { api: Api; version: number; update: () => void; desktop: boolean; ledger: boolean; top: () => void };
const states: Record<string, string> = {
  completed: 'Hoàn tất',
  cancelled: 'Đã hủy',
  waiting: 'Chờ giao',
  requested: 'Chờ phản hồi',
  scheduled: 'Đã hẹn',
};
const actions: Record<string, string> = { open: 'Mở tranh chấp', note: 'Lưu ghi chú', resolve: 'Đóng tranh chấp' };
const price = (d: Deal) => number(d.price || 0) + (d.type === 'sale' ? ' đ' : ' điểm');
const signed = (e: Entry) => (e.amount > 0 ? '+' : '') + number(e.amount);
const date = (s?: string) => (s ? dateTime(s) : '—');
const menu = (v: Record<string, string>) => Object.entries(v).map(([key, label]) => ({ key, label }));
export function Operations(props: Props) {
  const { ledger, api, desktop, update, version, top } = props;
  const [q, search] = useState(''),
    [status, select] = useState('all'),
    [page, go] = useState(1);
  const [detail, show] = useState<Entry | Deal>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const path = ledger ? '/admin/ledger' : '/admin/transactions';
  const query = 'q=' + encodeURIComponent(useDebounced(q)) + '&status=' + status;
  const data = useData<
    Page<Entry | Deal> & {
      counts: Record<string, number>;
      duplicates?: { _id: { source: string; user: string }; n: number }[];
    }
  >(api, path + '?' + query + '&page=' + page, version);
  const counters = ledger
    ? { issued: 'Đã phát hành', held: 'Đang giữ', paid: 'Đã chuyển', refunded: 'Đã hoàn' }
    : { all: 'Tổng giao dịch', live: 'Đang xử lý', completed: 'Hoàn tất', disputed: 'Tranh chấp' };
  const options = ledger
    ? menu({
        all: 'Tất cả',
        hold: 'Giữ điểm',
        payment: 'Chuyển điểm',
        refund: 'Hoàn điểm',
        reward: 'Thưởng QR',
        document: 'Thưởng PDF',
      })
    : menu({ all: 'Tất cả', live: 'Đang xử lý', completed: 'Hoàn tất', cancelled: 'Đã hủy', disputed: 'Tranh chấp' });
  async function download() {
    setBusy(true);
    setError('');
    try {
      if (ledger)
        await exportList<Entry>(
          api,
          path,
          query,
          'EduPoints.csv',
          ['Mã', 'Thành viên', 'Nguồn', 'Điểm', 'Số dư sau', 'Thời gian'],
          (e) => [e.key, e.name || e.user, e.reason, e.amount, e.balanceAfter ?? '', date(e.createdAt)],
        );
      else
        await exportList<Deal>(
          api,
          path,
          query,
          'Giao-dich.csv',
          ['Mã', 'Tài liệu', 'Người giao', 'Người nhận', 'Giá trị', 'Trạng thái', 'Tranh chấp', 'Lịch hẹn'],
          (d) => [
            d.id,
            d.title || '',
            d.sellerName || '',
            d.buyerName || '',
            price(d),
            states[d.status] || d.status,
            d.disputed ? 'Có' : '',
            d.time || '',
          ],
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (detail)
    return (
      <>
        <View style={s.wrap}>
          <Action
            label="Về danh sách"
            icon="arrow-back"
            onPress={() => {
              show(undefined);
              top();
            }}
          />
        </View>
        {'amount' in detail ? (
          <Panel title="Chi tiết biến động điểm">
            {keyValue('Thành viên', detail.name)}
            {keyValue('Mã người dùng', detail.user)}
            {keyValue('Nguồn', detail.reason)}
            {keyValue('Mã bút toán', detail.key)}
            {keyValue('Thời gian', date(detail.createdAt))}
            {detail.balanceAfter != null && keyValue('Số dư trước', number(detail.balanceAfter - detail.amount))}
            {keyValue('Thay đổi', signed(detail))}
            {keyValue(
              'Số dư sau',
              detail.balanceAfter != null ? number(detail.balanceAfter) : 'Bản ghi cũ chưa lưu số dư',
            )}
            <Action
              label="Lịch sử thành viên"
              onPress={() => {
                search(detail.user);
                show(undefined);
                select('all');
                go(1);
              }}
            />
          </Panel>
        ) : (
          <Transaction {...props} deal={detail} />
        )}
      </>
    );
  return (
    <>
      {heading(
        ledger ? 'EduPoints' : 'Giao dịch',
        'Chỉ số toàn hệ thống · CSV theo bộ lọc hiện tại',
        <Action label="Xuất CSV" icon="download-outline" kind="strong" disabled={busy} onPress={download} />,
      )}
      {!!error && <Text style={s.body}>{error}</Text>}
      {data.data && (
        <MetricGrid
          wide={desktop}
          items={Object.entries(counters).map(([key, title]) => ({ title, value: data.data!.counts[key] }))}
        />
      )}
      {ledger && data.data && (
        <Panel title="Kiểm tra thưởng trùng">
          {!data.data.duplicates?.length && (
            <Text style={s.muted}>Chưa phát hiện nhiều lần thưởng cùng nguồn cho một thành viên.</Text>
          )}
          {data.data.duplicates?.map((item, j) => (
            <Action
              key={j}
              label={'Kiểm tra ' + item.n + ' lần thưởng · ' + item._id.source}
              onPress={() => {
                select('all');
                search(item._id.source);
                go(1);
              }}
            />
          ))}
        </Panel>
      )}
      <Panel title={ledger ? 'Sổ biến động điểm' : 'Lịch sử giao dịch'}>
        <Choices
          selected={status}
          options={options}
          choose={(x) => {
            select(x);
            go(1);
          }}
        />
        <Search
          value={q}
          onChange={(v) => {
            search(v);
            go(1);
          }}
          placeholder={
            ledger ? 'Tên, mã thành viên, mã bút toán hoặc lý do' : 'Tài liệu, thành viên, mã giao dịch hoặc điểm hẹn'
          }
        />
        {renderResult(
          data,
          (d) => (
            <>
              {!d.rows.length && <Empty label="Không có kết quả phù hợp." />}
              {d.rows.map((row) => (
                <View key={row.id} style={[layout.tableRow, !desktop && layout.mobileRow]}>
                  {'amount' in row ? (
                    <>
                      <View style={desktop && s.flex}>
                        <Text style={s.bold}>{row.name || row.user}</Text>
                        <Text style={s.muted}>{date(row.createdAt)}</Text>
                      </View>
                      <View style={desktop && s.flex}>
                        <Text style={s.body}>{row.reason}</Text>
                      </View>
                      <Text style={s.bold}>{signed(row)} điểm</Text>
                    </>
                  ) : (
                    <>
                      <View style={desktop && s.flex}>
                        <Text style={s.bold}>{row.title || 'Tài liệu đã gỡ'}</Text>
                        <Text style={s.muted}>
                          #{row.id.slice(-6)} · {price(row)}
                        </Text>
                      </View>
                      <View style={desktop && s.flex}>
                        <Text style={s.body}>
                          {row.sellerName} → {row.buyerName}
                        </Text>
                        <Text style={s.muted}>{row.time}</Text>
                      </View>
                      <Text style={s.bold}>{row.disputed ? 'Tranh chấp' : states[row.status] || row.status}</Text>
                    </>
                  )}
                  <Action
                    label="Chi tiết"
                    onPress={() => {
                      show(row);
                      top();
                    }}
                  />
                </View>
              ))}
              <Pagination page={page} total={d.total} limit={10} go={go} />
            </>
          ),
          update,
        )}
      </Panel>
    </>
  );
}

function Transaction({ deal, api, version, update, desktop }: Props & { deal: Deal }) {
  const path = '/admin/transactions/' + deal.id;
  const data = useData<Detail>(api, path, version);
  const [note, setNote] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function act(action: string) {
    setBusy(true);
    setError('');
    try {
      await api(path + '/dispute', 'POST', { action, note, version: data.data?.version });
      setNote('');
      update();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return renderResult(
    data,
    (d) => (
      <>
        {heading(deal.title, 'Mã giao dịch · ' + deal.id, <Action label="Cập nhật" onPress={update} />)}
        <View style={[layout.split, desktop && layout.splitRow]}>
          <View style={[s.stack, desktop && s.flex]}>
            <Panel title="Thông tin giao nhận">
              {keyValue('Người giao', deal.sellerName)}
              {keyValue('Người nhận', deal.buyerName)}
              {keyValue('Trạng thái', states[deal.status])}
              {keyValue('Giá trị', price(deal))}
              {keyValue('Điểm hẹn', d.deal.location)}
              {keyValue('Lịch hẹn', d.deal.time)}
              {keyValue('Đã quét QR', date(d.deal.qrVerifiedAt))}
              {!!d.deal.cancellationReason && keyValue('Lý do hủy', d.deal.cancellationReason)}
            </Panel>
            <Panel title="Đối soát EduPoints">
              {d.entries.map((e) => (
                <View key={e.key}>{keyValue(e.reason, signed(e))}</View>
              ))}
              {!d.entries.length && <Text style={s.muted}>Chưa phát sinh điểm.</Text>}
            </Panel>
            {!!d.reports.length && (
              <Panel title="Báo cáo về bài đăng">
                {d.reports.map((r, j) => (
                  <Text key={j} style={s.body}>
                    {r.reason}
                  </Text>
                ))}
              </Panel>
            )}
          </View>
          <View style={desktop && s.flex}>
            <Panel
              title={d.open ? 'Tranh chấp đang mở' : 'Theo dõi tranh chấp'}
              subtitle="Ghi nhận nội bộ. Việc đóng hồ sơ không tự hủy giao dịch hoặc thay đổi số dư."
            >
              <Field label="Lý do hoặc kết quả xử lý" value={note} onChange={setNote} multiline />
              {!!error && <Text style={s.body}>{error}</Text>}
              <View style={s.wrap}>
                {(d.open ? ['note', 'resolve'] : ['open']).map((k) => (
                  <Action
                    key={k}
                    label={actions[k]}
                    onPress={() => act(k)}
                    kind={k === 'resolve' ? 'plain' : 'strong'}
                    disabled={busy || !note.trim() || note.length > 500}
                  />
                ))}
              </View>
              {d.history.map((n, j) => (
                <View key={j} style={layout.reference}>
                  <Text style={s.bold}>
                    {actions[n.action]} · {n.name}
                  </Text>
                  <Text style={s.muted}>{date(n.createdAt)}</Text>
                  <Text style={s.body}>{n.note}</Text>
                </View>
              ))}
            </Panel>
          </View>
        </View>
      </>
    ),
    update,
  );
}
