import { useState, type ComponentProps } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, Text, View,
  type StyleProp, type ViewStyle } from 'react-native';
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
  if (/kinh te|quan tri|tai chinh/.test(name)) return { icon: 'stats-chart-outline', ink: '#14634A', paper: '#E2F2EA' };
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

export function PdfPageCoverPreview({ id, onClose }: { id: string; onClose: () => void }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  return <Modal transparent animationType="fade" onRequestClose={onClose}>
    <View style={s.overlay}>
      <View accessibilityViewIsModal style={s.sheet}>
        <View style={s.heading}>
          <Text accessibilityRole="header" style={s.headingText}>Trang đầu PDF</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng xem trước" onPress={onClose} style={s.close}>
            <Ionicons name="close" size={21} color="#0F3D2E" />
          </Pressable>
        </View>
        <View style={s.stage}>
          {state !== 'error' && <Image accessibilityLabel="Xem trang PDF 1" resizeMode="contain"
            source={{ uri: endpoint + '/study/' + id + '/pages/1' }}
            onLoad={() => setState('ready')} onError={() => setState('error')} style={s.preview} />}
          {state === 'loading' && <ActivityIndicator color="#0D7490" />}
          {state === 'error' && <Text style={s.error}>Chưa tải được ảnh trang đầu. Bạn có thể mở PDF gốc từ chi tiết tài liệu.</Text>}
        </View>
      </View>
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  paper: { padding: 6, paddingLeft: 6, alignItems: 'center', justifyContent: 'center', gap: 4,
    overflow: 'hidden', borderWidth: 1, borderColor: '#D6E5E8' },
  compact: { padding: 3, paddingLeft: 3, gap: 1 },
  imageFrame: { padding: 0, paddingLeft: 0, backgroundColor: '#fff' },
  thumbnail: { width: '100%', height: '100%' },
  badge: { fontSize: 9, fontWeight: '800' },
  subject: { fontWeight: '700', textAlign: 'center', fontSize: 9, lineHeight: 11 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: '#10241B99' },
  sheet: { width: '100%', maxWidth: 560, height: '90%', maxHeight: 820, borderRadius: 18, backgroundColor: '#fff', padding: 12, gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headingText: { fontSize: 17, fontWeight: '800', color: '#0F3D2E' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EFF6F1', borderRadius: 22 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, overflow: 'hidden', backgroundColor: '#F4F8F5' },
  preview: { width: '100%', height: '100%', position: 'absolute' },
  error: { color: '#526B5F', padding: 14, textAlign: 'center' },
});
