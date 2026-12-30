// Hiển thị mã QR để người nhận xác nhận giao dịch.
import { palette } from '../../palette';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import type { Api } from '../../../services/api';
import { Button } from '../../ui';
import { styles } from '../../styles';
import type { Deal } from '../../models';
import { QrScanner } from './QrScanner';
import { useAction } from './useFeature';

const codePattern = /^[a-f0-9]{32}$/i;

export function DealQr({ api, deal, seller, update }: { api: Api; deal: Deal; seller: boolean; update: (deal: Deal) => void }) {
  const path = '/deals/' + deal._id;
  return seller
    ? <HandoffQr create={() => api(path + '/qr', 'POST')} />
    : <HandoffQr scan={async code => update(await api<Deal>(path + '/scan', 'POST', { code }))} />;
}

export function HandoffQr({ create, scan }: { create: () => Promise<{ code: string; expires: string }>; scan?: never } |
  { create?: never; scan: (code: string) => Promise<void> }) {
  const [issued, issue] = useState<{ code: string; expires: string }>();
  const [clock, setClock] = useState(Date.now);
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
      await scan?.(value);
    });
  }

  return <View style={s.card}>
    {create ? <>
      {valid ? <>
        <View style={s.timer}><Ionicons name="time-outline" size={17} color={palette.primary} />
          <Text style={s.timerText}>Còn {String(Math.floor(remaining / 60)).padStart(2, '0')}:{String(remaining % 60).padStart(2, '0')}</Text></View>
        <View accessibilityLabel="Mã QR giao nhận" style={s.qr}><QRCode value={issued.code} size={176} /></View>
        <Text style={s.heading}>Đưa mã cho người nhận quét</Text>
      </> : <>
        <View style={s.symbol}><Ionicons name="qr-code-outline" size={32} color={palette.primary} /></View>
        <Text style={s.heading}>{issued ? 'Mã QR đã hết hạn' : 'Tạo mã QR khi gặp người nhận'}</Text>
        <Text style={s.hint}>Mã có hiệu lực 5 phút.</Text>
      </>}
      <View style={styles.splitActions}>
        <Button caption={issued ? 'Tạo mã QR mới' : 'Tạo mã QR trao tay'} fill disabled={action.busy}
          onPress={() => void action.run(async () => {
            const next = await create();
            setClock(Date.now()); issue(next);
          })} />
      </View>
    </> : <>
      <View style={s.symbol}><Ionicons name="scan-outline" size={31} color={palette.primary} /></View>
      <Text style={s.heading}>Quét mã của người giao</Text>
      <Text style={s.hint}>Xác nhận khi bạn đã nhận đúng tài liệu tại điểm hẹn.</Text>
      <QrScanner scanned={submit} disabled={action.busy} />
    </>}
    {!!action.error && <Text accessibilityRole="alert" style={styles.notice}>{action.error}</Text>}
  </View>;
}

const s = StyleSheet.create({
  card: { padding: 13, gap: 11, borderRadius: 16, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  timer: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: palette.tint },
  timerText: { color: palette.primaryHover, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  qr: { padding: 12, backgroundColor: '#fff', alignSelf: 'center' },
  heading: { color: palette.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  hint: { color: palette.muted, fontSize: 13, textAlign: 'center' },
  symbol: { alignSelf: 'center', width: 51, height: 51, borderRadius: 15, backgroundColor: palette.tint, alignItems: 'center', justifyContent: 'center' },
});
