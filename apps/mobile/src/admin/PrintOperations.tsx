import { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Action, Field, Panel, s } from './ui';
import { useAction, useFeature } from '../student/features/network/useFeature';
import type { Api } from '../services/api';
import { money } from '../student/models';

const blank = { name: '', address: '', region: '', pagePrice: '', duplexPrice: '', bindingPrice: '' };
const labels = { name: 'Tên trạm', address: 'Địa chỉ', region: 'Tên tỉnh / thành phố', pagePrice: 'Giá một mặt / trang',
  duplexPrice: 'Giá hai mặt / trang', bindingPrice: 'Phí đóng gáy và bìa' };
type Order = { _id: string; title?: string; place?: string; pages: number; status: string; total: number; duplex: boolean; binding: boolean };
type Station = { _id: string; name: string; region: string; active: boolean; demo?: boolean };

export function PrintOperations({ api, endpoint, token }: { api: Api; endpoint: string; token: string }) {
  const stations = useFeature<Station[]>(api, '/admin/print/stations');
  const places = useFeature<(Station & { kind: string })[]>(api, '/admin/handoff/places');
  const orders = useFeature<Order[]>(api, '/admin/print/orders');
  const action = useAction();
  const [code, setCode] = useState('');
  const [place, setPlace] = useState({ name: '', address: '', region: '', kind: 'campus' });
  const [form, setForm] = useState(blank);
  const [notice, setNotice] = useState('');
  async function download(id: string) {
    const response = await fetch(endpoint + '/admin/print/orders/' + id + '/pdf', { headers: { Authorization: 'Bearer ' + token } });
    if (!response.ok) throw new Error('Không thể tải PDF của đơn in.');
    const href = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = href;
    link.download = 'edushare-' + id + '.pdf';
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  return <>
    <Panel title="Đơn in và nhận bản in">
      <Field label="Mã nhận bản in" value={code} onChange={setCode} />
      <View style={s.wrap}>
        <Action label="Xác nhận đã trả bản in" disabled={action.busy || !/^[a-f0-9]{32}$/.test(code.trim())}
          onPress={() => void action.run(async () => { await api('/print/redeem', 'POST', { code }); setCode(''); setNotice('Đã trả bản in.'); orders.refresh(); })} />
        <Action label="Tải lại đơn in" onPress={orders.refresh} />
      </View>
      {orders.data?.map(order => <Panel key={order._id} title={order.title || 'Đơn in'}>
        <Text style={s.body}>{order.place} · {order.pages} trang · {money(order.total)}</Text>
        <Text style={s.muted}>{order.duplex ? 'Hai mặt' : 'Một mặt'} · {order.binding ? 'Có đóng gáy' : 'Không đóng gáy'} ·
          {order.status === 'cancelled' ? ' Đã hủy' : order.status === 'ready' ? ' Sẵn sàng nhận' : order.status === 'collected' ? ' Đã nhận' : ' Chờ in'}</Text>
        <View style={s.wrap}>
          {Platform.OS === 'web' && ['requested', 'ready'].includes(order.status) && <Action label="Tải PDF để in" onPress={() => void action.run(() => download(order._id))} />}
          {order.status === 'requested' && <Action label="Đã in xong" disabled={action.busy} onPress={() => void action.run(async () => {
            await api('/admin/print/orders/' + order._id + '/ready', 'POST'); orders.refresh();
          })} />}
        </View>
      </Panel>)}
    </Panel>
    <Panel title="Trạm in liên kết">
      {stations.data?.map(station => <View key={station._id} style={s.wrap}>
        <Text style={s.body}>{station.name} · {station.region}{station.demo ? ' · Mô phỏng' : ''}</Text>
        <Action label={station.active ? 'Tạm đóng' : 'Mở lại'} disabled={action.busy} onPress={() => void action.run(async () => {
          await api('/admin/print/stations/' + station._id, 'PATCH', { active: !station.active }); stations.refresh();
        })} />
      </View>)}
      {(Object.keys(blank) as (keyof typeof blank)[]).map(key => <Field key={key} label={labels[key]}
        value={form[key]} onChange={value => setForm(previous => ({ ...previous, [key]: value }))} />)}
      <Action label="Thêm trạm in" disabled={action.busy || Object.values(form).some(value => !value.trim())}
        onPress={() => void action.run(async () => {
          await api('/admin/print/stations', 'POST', { ...form, pagePrice: Number(form.pagePrice),
            duplexPrice: Number(form.duplexPrice), bindingPrice: Number(form.bindingPrice) });
          setForm(blank); stations.refresh();
        })} />
    </Panel>
    <Panel title="Điểm hẹn trực tiếp">
      {places.data?.map(item => <View key={item._id} style={s.wrap}>
        <Text style={s.body}>{item.name} · {item.region}{item.kind === 'locker' ? ' · Smart Locker' : ''}{item.demo ? ' · Mô phỏng' : ''}</Text>
        <Action label={item.active ? 'Tạm đóng' : 'Mở lại'} disabled={action.busy} onPress={() => void action.run(async () => {
          await api('/admin/handoff/places/' + item._id, 'PATCH', { active: !item.active }); places.refresh();
        })} />
      </View>)}
      {(['name', 'address', 'region'] as const).map(key => <Field key={key} label={key === 'name' ? 'Tên điểm hẹn' : labels[key]}
        value={place[key]} onChange={value => setPlace(previous => ({ ...previous, [key]: value }))} />)}
      <View style={s.wrap}>
        <Action label="Điểm hẹn thông thường" kind={place.kind === 'campus' ? 'strong' : undefined}
          onPress={() => setPlace(previous => ({ ...previous, kind: 'campus' }))} />
        <Action label="Điểm hẹn Smart Locker" kind={place.kind === 'locker' ? 'strong' : undefined}
          onPress={() => setPlace(previous => ({ ...previous, kind: 'locker' }))} />
      </View>
      {place.kind === 'locker' && <Text style={s.muted}>Điểm gặp mặt. Hai bên quét QR trao tay tại điểm hẹn.</Text>}
      <View style={s.wrap}>
        <Action label="Thêm điểm hẹn" disabled={action.busy || !place.name.trim() || !place.region.trim() || !place.address.trim()}
          onPress={() => void action.run(async () => {
            await api('/admin/handoff/places', 'POST', place); setPlace({ name: '', address: '', region: '', kind: 'campus' }); places.refresh();
          })} />
      </View>
    </Panel>
    {!!(action.error || stations.error || orders.error || places.error || notice) && <Text style={s.body}>{action.error || stations.error || orders.error || places.error || notice}</Text>}
  </>;
}
