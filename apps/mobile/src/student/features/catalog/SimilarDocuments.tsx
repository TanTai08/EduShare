// Gợi ý tài liệu cùng môn hoặc chủ đề với tài liệu đang xem.
import { View } from 'react-native';
import type { Listing } from '../../../../../../packages/contracts';
import { Text } from '../../../components/Typography';
import type { Api } from '../../../services/api';
import { useFeature } from '../network/useFeature';
import { ListingTile } from './MobileShelf';

export function SimilarDocuments({ api, doc, viewerId, catalog, desktopWidth, saved, busy, onSave, onOpen }: {
  api: Api; doc: Listing; viewerId?: string; catalog: Listing[]; desktopWidth?: number;
  saved?: string[]; busy: boolean; onSave: (item: Listing) => void; onOpen: (item: Listing, batch?: string) => void;
}) {
  const personal = viewerId && !doc.id.startsWith('sample');
  const { data } = useFeature<{ batch?: string; items: Listing[] }>(api,
    personal ? '/recommendations?preview=1&similar=' + encodeURIComponent(doc.id) : '');
  const subject = doc.subject.trim().toLowerCase();
  const items = personal ? data?.items : catalog.filter(item => item.id !== doc.id && subject &&
    item.subject.trim().toLowerCase() === subject && !item.fulfilled && !item.reservation);
  if (!items?.length) return null;
  const limit = !desktopWidth ? 4 : desktopWidth >= 1360 ? 5 : desktopWidth >= 1120 ? 4 : 3;
  return <>
    <Text accessibilityRole="header" style={{ fontSize: desktopWidth ? 20 : 17, fontWeight: '700' }}>Tài liệu tương tự</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: desktopWidth ? '1.3%' : '3%', rowGap: 12 }}>
      {items.slice(0, limit).map(item =>
        <ListingTile key={item.id} item={item} desktopWidth={desktopWidth} saved={!!saved?.includes(item.id)} busy={busy}
          outside={false} onOpen={() => onOpen(item, data?.batch)} onSave={() => onSave(item)} />)}
    </View>
  </>;
}
