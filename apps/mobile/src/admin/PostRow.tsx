// Hiển thị thông tin và thao tác trên từng bài trong danh sách duyệt.
import { Pressable, View } from 'react-native';
import { Text } from '../components/Typography';
import { type Post, date, dateTime, price } from './models';
import { Action, Avatar, Cover, Icon, Pill, colors, s } from './ui';
import { layout } from './layout';

export function PostRow({
  item,
  desktop,
  compact = false,
  selected = false,
  showStatus,
  onSelect,
  onOpen,
}: {
  item: Post;
  desktop: boolean;
  compact?: boolean;
  selected?: boolean;
  showStatus?: boolean;
  onSelect?: () => void;
  onOpen: () => void;
}) {
  const canSelect = !compact && item.status === 'pending';
  if (!desktop) {
    const score = item.risk?.score;
    const tier = item.risk?.tier ?? 0;
    return (
      <View style={[layout.mobileRow, { borderColor: colors.line }, selected && layout.selected, { gap: 7 }]}>
        <View style={s.row}>
          <Cover post={item} card />
          <View style={[s.flex, { gap: 4 }]}>
            <Text documentTitle style={s.bold}>{item.title}</Text>
            <Text style={s.muted} numberOfLines={2}>
              {[item.owner?.name, item.owner?.school].filter(Boolean).join(' · ')}
            </Text>
            <Text style={s.muted}>
              {item.type === 'digital'
                ? item.fileFormat === 'doc' || item.fileFormat === 'docx'
                  ? 'Word'
                  : 'PDF'
                : item.category}{' '}
              · {price(item)}
            </Text>
            {score != null && (
              <Text
                style={{
                  alignSelf: 'flex-start',
                  fontWeight: '700',
                  fontSize: 12,
                  padding: 5,
                  borderRadius: 8,
                  color: tier === 3 ? colors.red : tier ? '#805b08' : colors.primary,
                  backgroundColor: tier === 3 ? colors.pink : tier ? colors.pale : colors.tint,
                }}
              >
                {score}/100 · {['Thấp', 'Kiểm tra', 'Ưu tiên cao', 'Tạm giữ'][tier]}
              </Text>
            )}
          </View>
          {canSelect && (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={'Chọn ' + item.title}
              accessibilityState={{ checked: selected }}
              hitSlop={9}
              onPress={onSelect}
            >
              <Icon name={selected ? 'checkbox' : 'square-outline'} size={23} />
            </Pressable>
          )}
        </View>
        <View style={s.between}>
          {showStatus ? (
            <Pill value={item.status} />
          ) : (
            <Text style={s.muted}>{date(item.submittedAt || item.createdAt)}</Text>
          )}
          <Action kind={compact ? 'review' : 'text'} label={item.status === 'pending' ? 'Xem duyệt →' : 'Chi tiết →'} onPress={onOpen} />
        </View>
      </View>
    );
  }
  return (
    <View key={item.id} style={[layout.tableRow, selected && layout.selected]}>
      <View style={[s.row, { flex: 2, minWidth: 0 }]}>
        {canSelect && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={'Chọn ' + item.title}
            accessibilityState={{ checked: selected }}
            onPress={onSelect}
          >
            <Icon name={selected ? 'checkbox' : 'square-outline'} />
          </Pressable>
        )}
        <Cover post={item} />
        <View style={s.flex}>
          <Text documentTitle style={s.bold}>{item.title}</Text>
          <Text style={s.muted}>{[item.category, item.subject].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      {desktop && (
        <View style={[s.row, s.flex]}>
          <Avatar person={item.owner} />
          <View style={s.flex}>
            <Text numberOfLines={1} style={s.bold}>
              {item.owner?.name || 'Người dùng'}
            </Text>
            <Text numberOfLines={1} style={s.muted}>
              {item.owner?.school}
            </Text>
          </View>
        </View>
      )}
      <View style={s.flex}>
        <Text style={s.bold}>{price(item)}</Text>
      </View>
      {desktop && (
        <View style={s.flex}>
          {compact ? (
            <Pill value={item.status} />
          ) : (
            <>
              <Text style={s.muted}>{dateTime(item.submittedAt || item.createdAt)}</Text>
              {showStatus && <Pill value={item.status} />}
            </>
          )}
        </View>
      )}
      <View style={s.flex}>
        <Action kind={compact ? 'review' : 'text'} label={item.status === 'pending' ? 'Xem duyệt →' : 'Chi tiết →'} onPress={onOpen} />
      </View>
    </View>
  );
}
