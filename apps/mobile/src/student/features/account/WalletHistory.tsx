import { palette } from '../../palette';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { Text } from '../../../components/Typography';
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
    {rows.map(p => {
      const debit = p.amount < 0;
      const color = debit ? '#AB352D' : palette.primaryHover;
      return <View key={p._id} style={[styles.panel, styles.row, {backgroundColor:'#fff'}]}>
        <View style={{backgroundColor:debit ? '#FDEAE8' : palette.selected, borderRadius:18, padding:8}}>
          <Ionicons name={debit ? 'arrow-up-outline' : 'arrow-down-outline'} color={color} size={18}/>
        </View>
        <View style={[styles.flex, {gap:4}]}>
          <Text style={styles.bold}>{p.reason}</Text>
          {!!p.createdAt && <Text style={styles.small}>{new Date(p.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</Text>}
        </View>
        <Text style={[styles.bold, {color}]}>{p.amount > 0 ? '+' : ''}{p.amount} điểm</Text>
      </View>;
    })}
    {!rows.length && state === 'end' && <View style={styles.emptyState}>
      <Ionicons name="wallet-outline" size={28} color={palette.primary}/>
      <Text style={styles.bold}>Chưa có giao dịch phù hợp</Text>
    </View>}
    {state !== 'end' && <Button alt disabled={state === 'loading'} caption={state === 'loading' ? 'Đang tải…' : state === 'error' ? 'Thử lại' : 'Xem thêm giao dịch'}
      onPress={() => state === 'error' ? setRetry(n => n+1) : setBefore(rows.at(-1)!._id)} />}
  </>;
}
