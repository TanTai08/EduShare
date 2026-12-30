// Dùng camera quét mã QR để xác nhận giao nhận tài liệu.
import { useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Button } from '../../ui';

export function QrScanner({ scanned, disabled }: { scanned: (value: string) => void; disabled: boolean }) {
  const [show, setShow] = useState(false);
  const [permission, request] = useCameraPermissions();
  return <>
    {show ? <>
      <CameraView style={{ height: 230 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={disabled ? undefined : ({ data }) => {
        setShow(false);
        scanned(data);
      }} />
      <Button caption="Đóng camera" alt onPress={() => setShow(false)} />
    </> : <Button caption="Quét mã của người giao" alt disabled={disabled} onPress={() => void (async () => {
      const result = permission?.granted ? permission : await request();
      setShow(result.granted);
    })()} />}
  </>;
}
