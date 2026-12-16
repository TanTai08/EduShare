import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { Api } from '../../../services/api';
import type { Point } from '../../models';
import { styles } from '../../styles';
import { Button, Segments } from '../../ui';

export function WalletHistory({ api, initial }: { api: Api; initial: Point[] }) {
  const [kind, setKind] = useState('');
  const [days, setDays] = useState('');
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (days) params.set('days', days);
  return <>
    <Text style={styles.bold}>Lịch sử EduPoints</Text>
    <Segments value={kind} change={setKind} items={[{id:'',label:'Tất cả'},{id:'credit',label:'Cộng điểm'},{id:'debit',label:'Trừ điểm'}]} />
    <Segments value={days} change={setDays} items={[{id:'',label:'Mọi lúc'},{id:'7',label:'7 ngày'},{id:'30',label:'30 ngày'}]} />
    <Entries key={params.toString()} api={api} query={params.toString()} initial={initial} />
  </>;
}

function Entries({ api, query, initial }: { api: Api; query: string; initial: Point[] }) {
  const [rows, setRows] = useState(query ? [] : initial);
  const [before, setBefore] = useState('');
  const [state, setState] = useState(query ? 'loading' : initial.length === 100 ? 'more' : 'end');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!query && !before) return;
    let active = true;
    setState('loading');
    void api<{entries:Point[]}>('/points?' + query + (before ? '&before=' + before : '')).then(({entries}) => {
      if (!active) return;
      setRows(old => before ? old.concat(entries) : entries);
      setState(entries.length === 100 ? 'more' : 'end');
    }).catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [api, before, query, retry]);
  return <>
    {rows.map(p => <View key={p._id} style={styles.panel}>
      <Text style={[styles.bold, {color:p.amount < 0 ? '#AB352D' : '#126846'}]}>{p.amount > 0 ? '+' : ''}{p.amount} điểm</Text>
      <Text style={styles.body}>{p.reason}</Text>
      {!!p.createdAt && <Text style={styles.small}>{new Date(p.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</Text>}
    </View>)}
    {!rows.length && state === 'end' && <Text style={styles.small}>Chưa có giao dịch phù hợp.</Text>}
    {state !== 'end' && <Button alt disabled={state === 'loading'} caption={state === 'loading' ? 'Đang tải…' : state === 'error' ? 'Thử lại' : 'Xem thêm giao dịch'}
      onPress={() => state === 'error' ? setRetry(n => n+1) : setBefore(rows.at(-1)!._id)} />}
  </>;
}
