import { useState } from 'react';
import { Text, View } from 'react-native';
import { Action, Field, Panel, s } from './ui';
import { useAction, useFeature } from '../student/features/network/useFeature';
import type { Api } from '../services/api';

const labels = { name: 'Tên điểm hẹn', address: 'Địa chỉ', region: 'Tên tỉnh / thành phố' };
type Place = { _id: string; name: string; region: string; active: boolean; demo?: boolean; kind: string };

export function HandoffPlaces({ api }: { api: Api }) {
  const places = useFeature<Place[]>(api, '/admin/handoff/places');
  const action = useAction();
  const [place, setPlace] = useState({ name: '', address: '', region: '', kind: 'campus' });
  return <>
    <Panel title="Điểm hẹn trực tiếp">
      {places.data?.map(item => <View key={item._id} style={s.wrap}>
        <Text style={s.body}>{item.name} · {item.region}{item.kind === 'locker' ? ' · Smart Locker' : ''}{item.demo ? ' · Mô phỏng' : ''}</Text>
        <Action label={item.active ? 'Tạm đóng' : 'Mở lại'} disabled={action.busy} onPress={() => void action.run(async () => {
          await api('/admin/handoff/places/' + item._id, 'PATCH', { active: !item.active }); places.refresh();
        })} />
      </View>)}
      {(['name', 'address', 'region'] as const).map(key => <Field key={key} label={labels[key]}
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
    {!!(action.error || places.error) && <Text style={s.body}>{action.error || places.error}</Text>}
  </>;
}
