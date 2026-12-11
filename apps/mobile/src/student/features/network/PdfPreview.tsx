import { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../ui';

export function PdfPreview({ image, page }: { image: string; page: number }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [aspectRatio, setAspectRatio] = useState(0.71);
  const [attempt, setAttempt] = useState(0);
  const uri = attempt ? image + '?retry=' + attempt : image;
  const resize = (width: number, height: number) => {
    if (width > 0 && height > 0) setAspectRatio(width / height);
  };
  return <View style={s.sheet}>
    {status === 'error' ? <View style={s.message}>
      <Text accessibilityRole="alert" style={s.copy}>Chưa tải được trang {page}. Bạn có thể thử lại hoặc tải tệp gốc.</Text>
      <Button caption="Tải lại trang" alt onPress={() => { setStatus('loading'); setAttempt(value => value + 1); }} />
    </View> : <>
      <Image accessibilityLabel={'Trang tài liệu ' + page} resizeMode="contain"
        source={{ uri }}
        onLoad={({ nativeEvent: { source } }) => {
          if (source) resize(source.width, source.height);
          else Image.getSize(uri, resize, () => {});
          setStatus('ready');
        }}
        onError={() => setStatus('error')} style={[s.page, { aspectRatio }]} />
      {status === 'loading' && <View style={s.loading} pointerEvents="none">
        <ActivityIndicator accessibilityLabel={'Đang tải trang ' + page} color="#0D7490" />
      </View>}
    </>}
  </View>;
}

const s = StyleSheet.create({
  sheet: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#D6E5E8', borderRadius: 14, overflow: 'hidden' },
  page: { width: '100%', backgroundColor: '#fff' },
  loading: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  message: { padding: 16, gap: 10 },
  copy: { color: '#526B5F' },
});
