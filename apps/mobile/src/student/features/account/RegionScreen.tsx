import { palette } from '../../palette';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { academicRegions } from '../../../../../../packages/contracts';
import { searchable } from '../../models';

export function RegionScreen({ profileRegion, selected, query, setQuery, choose }: {
  profileRegion?: string; selected: string; query: string; setQuery: (query: string) => void; choose: (region: string) => void;
}) {
  const keyword = searchable(query.trim());
  const matches = academicRegions.filter(item => searchable(item.name).includes(keyword));
  return <>
    <View style={s.hero}>
      <View style={s.heroRow}>
        <View style={s.symbol}><Ionicons name="location-outline" color="#D7F0AE" size={23} /></View>
        <View style={s.copy}>
          <Text style={s.eyebrow}>Khu vực hồ sơ</Text>
          <Text style={s.name}>{profileRegion || 'Chưa chọn khu vực'}</Text>
        </View>
      </View>
      <Text style={s.description}>Mua bán và nhận bằng điểm áp dụng trong cùng khu vực. File miễn phí có thể tải ở mọi nơi.</Text>
    </View>
    <View style={s.search}>
      <Ionicons name="search-outline" color={palette.muted} size={18} />
      <TextInput accessibilityLabel="Tìm tỉnh hoặc thành phố" placeholder="Tìm tỉnh hoặc thành phố"
        placeholderTextColor={palette.muted} value={query} onChangeText={setQuery} style={s.input} />
    </View>
    <ScrollView style={s.list} contentContainerStyle={s.listContent} nestedScrollEnabled keyboardShouldPersistTaps="handled">
      {matches.map(({ id, name }) => {
        const checked = name === selected;
        return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: checked }} aria-pressed={checked}
          accessibilityLabel={name} onPress={() => choose(name)} style={[s.option, checked && s.selected]}>
          <Ionicons name="location-outline" color={checked ? palette.selected : palette.muted} size={17} />
          <Text style={[s.label, checked && s.selectedLabel]}>{name}</Text>
          {checked && <Ionicons name="checkmark" color="#DBF3C1" size={17} />}
        </Pressable>;
      })}
      {!matches.length && <Text style={s.empty}>Không tìm thấy tỉnh hoặc thành phố phù hợp.</Text>}
    </ScrollView>
  </>;
}

const s = StyleSheet.create({
  hero: { padding: 15, gap: 9, borderRadius: 19, backgroundColor: palette.navy },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  symbol: { width: 43, height: 43, borderRadius: 12, backgroundColor: palette.primary, justifyContent: 'center', alignItems: 'center' },
  copy: { flex: 1, gap: 2 },
  eyebrow: { color: palette.selected, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  name: { color: '#fff', fontSize: 22, fontWeight: '700' },
  description: { color: palette.line, fontSize: 12, lineHeight: 17 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderColor: palette.line, borderWidth: 1,
    borderRadius: 12, paddingHorizontal: 12, minHeight: 42 },
  input: { flex: 1, minWidth: 0, fontSize: 14, color: palette.ink, paddingVertical: 8 },
  list: { maxHeight: 414, borderRadius: 17, borderColor: palette.line, borderWidth: 1, backgroundColor: '#fff' },
  listContent: { padding: 6 },
  option: { minHeight: 40, borderRadius: 11, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  selected: { backgroundColor: palette.primaryHover },
  label: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: '600' },
  selectedLabel: { color: '#fff', fontWeight: '700' },
  empty: { padding: 14, color: palette.muted, fontSize: 13 },
});
