// Hiển thị chân trang EduShare trên trình duyệt.
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../components/Typography';
import { bookListingCategory, pdfListingCategory, photoListingCategory } from '../../../../packages/contracts';
import { palette } from './palette';

const categories = [
  ['Tài liệu số', pdfListingCategory], ['Giáo trình', bookListingCategory], ['Tài liệu photo', photoListingCategory],
] as const;
const benefits = [
  ['book-outline','Kho học liệu','Chia sẻ giữa sinh viên'],
  ['shield-checkmark-outline','Kiểm duyệt nội dung','Duyệt trước khi đăng'],
  ['wallet-outline','Tích lũy EduPoints','Nhận điểm khi chia sẻ'],
  ['people-outline','Giao nhận trực tiếp','Hẹn gặp tại trường'],
] as const;

export function WebFooter({ compact, browse, community, assistant, publish, wallet, deals, library, top }: {
  compact?: boolean; browse: (category: typeof categories[number][1]) => void;
  community: () => void; assistant: () => void; publish: () => void; wallet: () => void;
  deals: () => void; library: () => void; top: () => void;
}) {
  const narrow = useWindowDimensions().width < 1160;
  const groups: [string, [string, () => void][]][] = [
    ['Khám phá', categories.map(([label, category]) => [label, () => browse(category)])],
    ['Học tập', [['Thư viện của tôi',library],['Cộng đồng',community],['Trợ lý AI',assistant]]],
    ['Chia sẻ', [['Đăng tài liệu',publish],['Ví EduPoints',wallet],['Lịch sử giao dịch',deals]]],
  ];
  return <View style={s.footer}>
    <View style={s.inner}>
      {!compact && <>
      <View style={s.row}>{benefits.map(([icon,title,hint]) =>
        <View key={title} style={[s.column,narrow && s.half,s.benefit]}>
          <View style={s.icon}><Ionicons name={icon} size={21} color={palette.ink} /></View>
          <View style={{flex:1}}><Text style={s.title}>{title}</Text><Text style={s.caption}>{hint}</Text></View>
        </View>)}</View>
      <View style={[s.row,s.middle]}>
        <View style={[s.column,narrow && s.half]}><Text style={{fontSize:23,fontWeight:'700'}}>EduShare</Text>
          <Text style={s.link}>Chia sẻ học liệu, kết nối sinh viên trên khắp Việt Nam.</Text>
        </View>
        {groups.map(([title,links]) => <View key={title} style={[s.column,narrow && s.half]}>
          <Text style={s.title}>{title}</Text>
          {links.map(([name,action]) => <Pressable key={name} accessibilityRole="button" onPress={action}>
            <Text style={s.link}>{name}</Text>
          </Pressable>)}
        </View>)}
      </View>
      </>}
      <View style={[s.row,{justifyContent:'space-between'}]}>
        <Text style={s.caption}>© {new Date().getFullYear()} EduShare. Bảo lưu mọi quyền.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Lên đầu trang" onPress={top} style={s.benefit}>
          <Text style={s.link}>Lên đầu trang</Text><Ionicons name="arrow-up" size={16}/>
        </Pressable>
      </View>
    </View>
  </View>;
}
const s = StyleSheet.create({
  footer:{backgroundColor:palette.tint,borderTopWidth:1,borderColor:palette.line},
  inner:{width:'100%',maxWidth:1440,alignSelf:'center',padding:24,gap:20},
  row:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:16},
  middle:{alignItems:'flex-start',paddingVertical:22,borderTopWidth:1,borderBottomWidth:1,borderColor:'#DADBDD'},
  half:{flexBasis:'46%'},
  column:{flexBasis:'22%',flexGrow:1,gap:7},
  benefit:{flexDirection:'row',alignItems:'center',gap:10},
  icon:{padding:10,borderRadius:12,backgroundColor:palette.launch},
  title:{fontSize:14,fontWeight:'600'},
  link:{fontSize:13,lineHeight:20,color:palette.secondary},
  caption:{fontSize:12,color:palette.muted},
});
