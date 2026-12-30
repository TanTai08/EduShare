// Hiển thị ảnh bìa tài liệu PDF.
import { palette } from '../../palette';
import { useState, type ComponentProps } from 'react';
import { Image, StyleSheet, View,
  type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import type { Listing } from '../../../../../../packages/contracts';
import { endpoint } from '../../../services/api';
import { searchable } from '../../models';

export type PdfCoverData = Pick<Listing, 'title'> & Partial<Pick<Listing, 'id' | 'subject' | 'hasPdfThumbnail' | 'fileFormat'>>;

type Theme = { icon: ComponentProps<typeof Ionicons>['name']; ink: string; paper: string };
function subjectTheme(subject: string): Theme {
  const name = searchable(subject);
  if (/mang|an toan|bao mat/.test(name)) return { icon: 'globe-outline', ink: '#0D607B', paper: '#E6F5FA' };
  if (/lap trinh|du lieu|tin hoc|he dieu hanh/.test(name)) return { icon: 'code-slash-outline', ink: '#514887', paper: '#EEEBFA' };
  if (/toan|xac suat|thong ke/.test(name)) return { icon: 'calculator-outline', ink: '#8B530A', paper: '#FCF1DD' };
  if (/kinh te|quan tri|tai chinh/.test(name)) return { icon: 'stats-chart-outline', ink: palette.primaryHover, paper: palette.selected };
  return { icon: 'document-text-outline', ink: '#0D607B', paper: '#EAF4F7' };
}

export function PdfCover({ doc, frame, compact }: { doc: PdfCoverData; frame: StyleProp<ViewStyle>; compact?: boolean }) {
  const url = doc.id && doc.hasPdfThumbnail ? endpoint + '/documents/' + doc.id + '/pdf-cover' : undefined;
  const [failedUrl, setFailedUrl] = useState<string>();
  const theme = subjectTheme(doc.subject || doc.title);
  if (url && url !== failedUrl) {
    return <View style={[frame, s.paper, s.imageFrame]}>
      <Image accessibilityLabel="Ảnh trang đầu PDF" source={{ uri: url }} resizeMode="contain"
        onError={() => setFailedUrl(url)} style={s.thumbnail} />
    </View>;
  }
  return <View style={[frame, s.paper, { backgroundColor: theme.paper }, compact && s.compact]}>
    <Text style={[s.badge, { color: theme.ink }]}>{doc.fileFormat?.toUpperCase() || 'PDF'}</Text>
    <Ionicons name={theme.icon} size={compact ? 17 : 23} color={theme.ink} />
    {!compact && <Text numberOfLines={2} style={[s.subject, { color: theme.ink }]}>{doc.subject || doc.title}</Text>}
  </View>;
}


const s = StyleSheet.create({
  paper: { padding: 6, paddingLeft: 6, alignItems: 'center', justifyContent: 'center', gap: 4,
    overflow: 'hidden', borderWidth: 1, borderColor: '#D6E5E8' },
  compact: { padding: 3, paddingLeft: 3, gap: 1 },
  imageFrame: { padding: 0, paddingLeft: 0, backgroundColor: '#fff' },
  thumbnail: { width: '100%', height: '100%' },
  badge: { fontSize: 9, fontWeight: '800' },
  subject: { fontWeight: '700', textAlign: 'center', fontSize: 9, lineHeight: 11 },
});
