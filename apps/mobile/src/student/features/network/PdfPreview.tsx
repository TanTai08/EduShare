import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { styles } from '../../styles';

export function PdfPreview({ image, page }: { url: string; image: string; page: number }) {
  const [failed, setFailed] = useState(false);
  return <View style={styles.panel}>
    {failed ? <Text style={styles.small}>Chưa tải được ảnh trang. Bạn có thể mở PDF gốc.</Text> :
      <Image accessibilityLabel={'Trang PDF ' + page} resizeMode="contain" source={{ uri: image }}
        onError={() => setFailed(true)} style={{ width: '100%', aspectRatio: 0.71, backgroundColor: '#fff', borderRadius: 10 }} />}
  </View>;
}
