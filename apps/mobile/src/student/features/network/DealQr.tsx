import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import type { Api } from '../../../services/api';
import { Button, Field } from '../../ui';
import { styles } from '../../styles';
import type { Deal } from '../../models';
import { QrScanner } from './QrScanner';
import { useAction } from './useFeature';

const codePattern = /^[a-f0-9]{32}$/i;

export function DealQr({ api, deal, seller, update }: { api: Api; deal: Deal; seller: boolean; update: (deal: Deal) => void }) {
  const [issued, issue] = useState<{ code: string; expires: string }>();
  const [clock, setClock] = useState(Date.now);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState('');
  const action = useAction();
  const remaining = issued ? Math.max(0, Math.ceil((Date.parse(issued.expires) - clock) / 1000)) : 0;
  const valid = !!issued && remaining > 0;

  useEffect(() => {
    if (!valid) return;
    const interval = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [valid]);

  function submit(raw: string) {
    void action.run(async () => {
      const value = raw.trim();
      if (!codePattern.test(value)) throw new Error('Mã trao tay cần có 32 ký tự hợp lệ.');
      update(await api<Deal>('/deals/' + deal._id + '/scan', 'POST', { code: value }));
    });
  }

  return <View style={s.card}>
    {seller ? <>
      {valid ? <>
        <View style={s.timer}><Ionicons name="time-outline" size={17} color="#1B7F5A" />
          <Text style={s.timerText}>Còn {String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</Text></View>
        <View accessibilityLabel="Mã QR giao nhận" style={s.qr}><QRCode value={issued.code} size={176} /></View>
        <Text style={s.heading}>Đưa mã cho người nhận quét</Text>
        <Text selectable style={s.code}>{issued.code}</Text>
        {copied && <Text accessibilityLiveRegion="polite" style={s.hint}>Đã sao chép mã trao tay.</Text>}
      </> : <>
        <View style={s.symbol}><Ionicons name="qr-code-outline" size={32} color="#1B7F5A" /></View>
        <Text style={s.heading}>{issued ? 'Mã QR đã hết hạn' : 'Tạo mã QR khi gặp người nhận'}</Text>
        <Text style={s.hint}>Mã có hiệu lực 5 phút.</Text>
      </>}
      <View style={styles.splitActions}>
        {valid && <Button caption="Sao chép mã" alt fill disabled={action.busy} onPress={() => void action.run(async () => {
          if (Date.now() >= Date.parse(issued.expires)) { setClock(Date.now()); return; }
          if (!await Clipboard.setStringAsync(issued.code)) throw new Error('Không sao chép được. Bạn có thể chọn mã bên dưới QR.');
          setCopied(true);
        })} />}
        <Button caption={issued ? 'Tạo mã QR mới' : 'Tạo mã QR trao tay'} fill disabled={action.busy}
          onPress={() => void action.run(async () => {
            const next = await api<{ code: string; expires: string }>('/deals/' + deal._id + '/qr', 'POST');
            setClock(Date.now()); setCopied(false); issue(next);
          })} />
      </View>
    </> : <>
      <View style={s.symbol}><Ionicons name="scan-outline" size={31} color="#1B7F5A" /></View>
      <Text style={s.heading}>{Platform.OS === 'web' ? 'Nhập mã của người giao' : 'Quét mã của người giao'}</Text>
      <Text style={s.hint}>Xác nhận khi bạn đã nhận đúng tài liệu tại điểm hẹn.</Text>
      <QrScanner scanned={submit} disabled={action.busy} />
      <Field appearance="site" label="Mã trao tay" placeholder="Nhập 32 ký tự" value={code} change={setCode} maxLength={32} />
      <Button caption="Xác nhận nhận sách" onPress={() => submit(code)} disabled={action.busy || !codePattern.test(code.trim())} />
    </>}
    {!!action.error && <Text accessibilityRole="alert" style={styles.notice}>{action.error}</Text>}
  </View>;
}

const s = StyleSheet.create({
  card: { padding: 13, gap: 11, borderRadius: 16, borderWidth: 1, borderColor: '#DAE9E1', backgroundColor: '#fff' },
  timer: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E4F4EB' },
  timerText: { color: '#146B4B', fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  qr: { padding: 12, backgroundColor: '#fff', alignSelf: 'center' },
  heading: { color: '#10241B', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  code: { color: '#526B5F', fontSize: 12, textAlign: 'center' },
  hint: { color: '#526B5F', fontSize: 13, textAlign: 'center' },
  symbol: { alignSelf: 'center', width: 51, height: 51, borderRadius: 15, backgroundColor: '#E4F4EB', alignItems: 'center', justifyContent: 'center' },
});
