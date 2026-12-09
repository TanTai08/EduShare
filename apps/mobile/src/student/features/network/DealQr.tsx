import { useState } from 'react';
import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import type { Api } from '../../../services/api';
import { Button, Field } from '../../ui';
import { styles } from '../../styles';
import type { Deal } from '../../models';
import { QrScanner } from './QrScanner';
import { useAction } from './useFeature';

export function DealQr({ api, deal, seller, update }: { api: Api; deal: Deal; seller: boolean; update: (deal: Deal) => void }) {
  const [issued, issue] = useState<{ code: string; expires: string }>();
  const [code, setCode] = useState('');
  const action = useAction();
  function submit(value: string) {
    void action.run(async () => update(await api<Deal>('/deals/' + deal._id + '/scan', 'POST', { code: value })));
  }
  return <View style={styles.panel}>
    {seller ? <>
      <Text style={styles.body}>Khi hai bên gặp mặt, tạo mã và đưa cho người nhận quét. Mã có hiệu lực 5 phút.</Text>
      <Button caption={issued ? 'Tạo mã QR mới' : 'Tạo mã QR trao tay'} disabled={action.busy}
        onPress={() => void action.run(async () => issue(await api('/deals/' + deal._id + '/qr', 'POST')))} />
      {issued && <><QRCode value={issued.code} size={154} /><Text selectable style={styles.small}>{issued.code}</Text></>}
    </> : <>
      <QrScanner scanned={submit} disabled={action.busy} />
      <Field label="Hoặc nhập mã trao tay" value={code} change={setCode} maxLength={32} />
      <Button caption="Xác nhận nhận sách" onPress={() => submit(code)} disabled={action.busy || !/^[a-f0-9]{32}$/i.test(code.trim())} />
    </>}
    {!!action.error && <Text accessibilityRole="alert" style={styles.notice}>{action.error}</Text>}
  </View>;
}
