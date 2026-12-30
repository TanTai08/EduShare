// Xem lịch sử cộng, trừ và lọc giao dịch EduPoints.
import { palette } from '../../palette';
import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Typography';
import type { Api } from '../../../services/api';
import type { Point } from '../../models';
import { styles } from '../../styles';
import { Button, Segments } from '../../ui';

export function WalletHistory({ api, initial }: { api: Api; initial: Point[] }) {
  const [kind, setKind] = useState('');
  const [days, setDays] = useState('');
  const [expanded, setExpanded] = useState(false);
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (days) params.set('days', days);
  return <>
    <View style={s.header}>
      <Text style={s.title}>Lịch sử EduPoints</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={days ? days + " ngày" : "Mọi lúc"} accessibilityState={{expanded}} onPress={() => setExpanded(!expanded)} style={s.trigger}>
        <Ionicons name="calendar-outline" color={palette.ink} size={16} />
        <Text style={s.label}>{days ? days + ' ngày' : 'Mọi lúc'}</Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color={palette.ink} />
      </Pressable>
    </View>
    {expanded && <Segments value={days} change={id => {setDays(id); setExpanded(false);}} items={[{id:'',label:'Mọi lúc'},{id:'7',label:'7 ngày'},{id:'30',label:'30 ngày'}]} />}
    <Segments value={kind} change={setKind} items={[{id:'',label:'Tất cả'},{id:'credit',label:'Cộng điểm'},{id:'debit',label:'Trừ điểm'}]} />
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
    <View>{rows.map(p => {
      const date = p.createdAt && new Date(p.createdAt);
      const icon = /quiz/i.test(p.reason) ? 'clipboard-outline' : /pdf/i.test(p.reason) ? 'document-text-outline' :
        /qr/i.test(p.reason) ? 'qr-code-outline' : /giao nhận/i.test(p.reason) ? 'cube-outline' :
        /bản in/i.test(p.reason) ? 'print-outline' : p.amount < 0 ? 'arrow-up-outline' : 'arrow-down-outline';
      return <View key={p._id} style={s.entry}>
        <View style={s.icon}><Ionicons name={icon} color={palette.ink} size={19}/></View>
        <View style={[styles.flex, {gap:4}]}>
          <Text style={s.label}>{p.reason}</Text>
          {!!date && <Text style={s.time}>{date.toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})} · {date.toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</Text>}
        </View>
        <Text style={s.amount}>{p.amount > 0 ? '+' : ''}{p.amount} điểm</Text>
      </View>;
    })}</View>
    {!rows.length && state === 'end' && <View style={styles.emptyState}>
      <Ionicons name="wallet-outline" size={28} color={palette.primary}/>
      <Text style={styles.bold}>Chưa có giao dịch phù hợp</Text>
    </View>}
    {state !== 'end' && <Button alt disabled={state === 'loading'} caption={state === 'loading' ? 'Đang tải…' : state === 'error' ? 'Thử lại' : 'Xem thêm giao dịch'}
      onPress={() => state === 'error' ? setRetry(n => n+1) : setBefore(rows.at(-1)!._id)} />}
  </>;
}

const s = StyleSheet.create({
  header: { flexDirection:'row', flexWrap:'wrap', gap:6, alignItems:'center', justifyContent:'space-between' },
  title: { fontSize:17, fontWeight:'600', color:palette.ink },
  trigger: { flexDirection:'row', alignItems:'center', gap:6, minHeight:38, paddingHorizontal:10, backgroundColor:palette.tint, borderRadius:12 },
  entry: { flexDirection:'row', alignItems:'center', gap:10, paddingVertical:12, borderBottomWidth:1, borderColor:palette.line },
  label: { fontSize:13, fontWeight:'500', color:palette.ink },
  time: { fontSize:12, color:palette.muted },
  icon: { padding:9, borderRadius:20, backgroundColor:palette.selected },
  amount: { color:palette.ink, fontSize:14, fontWeight:'600' },
});
