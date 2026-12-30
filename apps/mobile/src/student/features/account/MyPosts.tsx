// Theo dõi trạng thái và thao tác với tài liệu đã đăng.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isPublishedListingType, type Listing } from '../../../../../../packages/contracts';
import { Text } from '../../../components/Typography';
import { price, status, type User } from '../../models';
import { palette } from '../../palette';
import { BookCover, Segments } from '../../ui';
import { styles } from '../../styles';
import { ProfileAvatar } from './AccountScreen';

export function MyPosts({me, items, onProfile, onOpen, onEdit}: {
  me: User; items: Listing[]; onProfile: () => void; onOpen: (item: Listing) => void; onEdit: (item: Listing) => void;
}) {
  const [filter, choose] = useState('');
  const rows = items.filter(item => !filter || item.status === filter);
  return <>
    <Pressable accessibilityRole="button" onPress={onProfile} style={s.row}>
      <ProfileAvatar user={me} />
      <View style={styles.flex}><Text style={s.name}>{me.name}</Text><Text style={styles.small}>{me.school || me.region}</Text></View>
      <Ionicons name="chevron-forward" size={16} color={palette.ink} />
    </Pressable>
    <Segments value={filter} change={choose} items={[{id:'',label:'Tất cả'},{id:'pending',label:'Chờ duyệt'},{id:'revision',label:'Cần sửa'}]} />
    <View>{rows.map(item => {
      const legacy = !isPublishedListingType(item.type);
      const editable = !item.fulfilled && (item.status === 'revision' || (legacy && ['approved','pending'].includes(item.status)));
      return <View key={item.id} style={s.post}>
        <Pressable accessibilityRole="button" onPress={() => onOpen(item)} style={s.row}>
          <View style={s.cover}><BookCover doc={item} compact /></View>
          <View style={[styles.flex, {gap: 4}]}>
            <Text documentTitle style={s.name}>{item.title}</Text>
            <Text style={styles.small}>{price(item)}{!item.fulfilled && ' · ' + (status[item.status] || item.status)}</Text>
            {!!item.feedback && <Text style={styles.small}>{item.feedback}</Text>}
          </View>
          <Ionicons name="chevron-forward" size={16} color={palette.ink} />
        </Pressable>
        {editable && <Pressable accessibilityRole="button" onPress={() => onEdit(item)} style={s.edit}>
          <Text style={s.name}>{legacy ? 'Chọn hình thức giao dịch mới' : 'Sửa và gửi lại'}</Text>
        </Pressable>}
      </View>;
    })}</View>
    {!rows.length && <Text style={styles.small}>{filter ? 'Không có bài đăng ở trạng thái này.' : 'Bạn chưa đăng tài liệu nào.'}</Text>}
    {rows.some(item => item.status === 'revision' && !item.fulfilled) && <View style={[s.row, s.hint]}>
      <Ionicons name="information-circle-outline" size={18} color={palette.ink} />
      <Text style={styles.flex}>Cập nhật thông tin còn thiếu và gửi lại để được duyệt.</Text>
    </View>}
  </>;
}

export function NewPostButton({onPress}: {onPress: () => void}) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={[s.row, s.publish]}>
    <Ionicons name="add" color={palette.onAccent} size={21} /><Text style={[s.name,{color:palette.onAccent}]}>Đăng tài liệu mới</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  row: { flexDirection:'row', alignItems:'center', gap:12 },
  name: { color:palette.ink, fontSize:14, fontWeight:'600' },
  cover: { borderRadius: 5, backgroundColor: '#fff', boxShadow: '0 2px 8px #0002' },
  post: { borderBottomWidth:1, borderColor:palette.line, paddingVertical:14, gap:8 },
  edit: { alignSelf:'flex-start', marginLeft:62, padding:10, borderRadius:10, backgroundColor:palette.tint },
  hint: { padding:14, borderRadius:14, backgroundColor:palette.selected },
  publish: { justifyContent:'center', minHeight:48, borderRadius:14, backgroundColor:palette.accent },
});
