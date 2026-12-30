// Chọn điều kiện lọc và sắp xếp tài liệu trên trang khám phá.
import { palette } from '../../palette';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { academicRegions, discoverySorts, type DiscoveryFilters as Filters } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { searchable } from '../../models';
import { useFeature } from '../network/useFeature';

export const initialDiscoveryFilters: Filters = { school: '', schoolRegion: '', sort: 'downloads' };
type School = { id: string; name: string; region: string };
const prioritySchools = ['vku', 'dut', 'due', 'ued', 'ufl', 'duytan', 'donga', 'smp'];
const schoolLabels: Record<string, string> = {
  dut: 'ĐH Bách khoa (ĐHĐN)', vku: 'ĐH CNTT & TT Việt – Hàn (VKU)', due: 'ĐH Kinh tế (ĐHĐN)',
  ued: 'ĐH Sư phạm (ĐHĐN)', ufl: 'ĐH Ngoại ngữ (ĐHĐN)', duytan: 'ĐH Duy Tân', donga: 'ĐH Đông Á', smp: 'Trường Y Dược (ĐHĐN)',
};

export function DiscoveryFilters({ api, value, region, onClose, onApply }: {
  api: Api; value: Filters; region: string; onClose: () => void; onApply: (value: Filters) => void;
}) {
  const [draftRegion, setDraftRegion] = useState(region);
  const [schoolId, setSchoolId] = useState(value.schoolRegion === region ? value.school : '');
  const [pickingRegion, setPickingRegion] = useState(false);
  const [query, setQuery] = useState('');
  const [regionQuery, setRegionQuery] = useState('');
  const schools = useFeature<School[]>(api, '/schools?region=' + encodeURIComponent(draftRegion));
  const term = searchable(query.trim());
  const priority = (id: string) => prioritySchools.includes(id) ? prioritySchools.indexOf(id) : prioritySchools.length;
  const options = (schools.data ?? [])
    .filter(school => !term || searchable([school.name, schoolLabels[school.id], school.id].filter(Boolean).join(' ')).includes(term))
    .sort((a, b) => priority(a.id) - priority(b.id));
  const selectedSchool = schools.data?.find(school => school.id === schoolId);
  const visibleRegions = academicRegions.filter(item => searchable(item.name).includes(searchable(regionQuery.trim())));
  const reset = () => { setDraftRegion(region); setSchoolId(''); setQuery(''); setPickingRegion(false); };

  return <FilterSheet title={pickingRegion ? 'Chọn khu vực' : 'Lọc theo trường học'}
    onClose={pickingRegion ? () => setPickingRegion(false) : onClose}
    onClear={!pickingRegion && value.schoolRegion ? () => onApply({ ...value, school: '', schoolRegion: '' }) : undefined}
    footer={!pickingRegion && <View style={s.actions}>
      <Pressable accessibilityRole="button" style={[s.action, s.reset]} onPress={reset}><Text style={s.resetText}>Đặt lại</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={!!schoolId && !selectedSchool}
        style={[s.action, s.apply, !!schoolId && !selectedSchool && s.disabled]}
        onPress={() => onApply({ ...value, school: schoolId, schoolRegion: draftRegion })}>
        <Text style={s.applyText}>Áp dụng</Text>
      </Pressable>
    </View>}>
    {pickingRegion ? <>
      <SearchField label="Tìm tỉnh hoặc thành phố" value={regionQuery} onChange={setRegionQuery} />
      {!!visibleRegions.length && <View style={s.optionList}>{visibleRegions.map(item => <OptionRow key={item.id}
        label={item.name} icon="location-outline" selected={item.name === draftRegion} onPress={() => {
          if (item.name !== draftRegion) { setDraftRegion(item.name); setSchoolId(''); setQuery(''); }
          setRegionQuery(''); setPickingRegion(false);
        }} />)}</View>}
      {!visibleRegions.length && <Text style={s.note}>Không tìm thấy khu vực phù hợp</Text>}
    </> : <>
      <View style={s.group}>
        <Text accessibilityRole="header" style={s.groupTitle}>Khu vực</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Chọn khu vực · ' + draftRegion}
          style={s.regionButton} onPress={() => setPickingRegion(true)}>
          <Ionicons name="location" color={palette.primaryHover} size={20} />
          <Text style={s.regionName}>{draftRegion}</Text>
          <Ionicons name="chevron-down" color={palette.primaryHover} size={16} />
        </Pressable>
      </View>
      <View style={s.group}>
        <Text accessibilityRole="header" style={s.groupTitle}>Trường học</Text>
        <SearchField label="Tìm nhanh tên trường" value={query} onChange={setQuery} />
        <View style={s.optionList}>
          <OptionRow label={'Tất cả các trường tại ' + draftRegion} icon="school-outline"
            selected={!schoolId} onPress={() => setSchoolId('')} />
          {options.map(school => <OptionRow key={school.id} label={schoolLabels[school.id] || school.name}
            icon="school-outline" selected={schoolId === school.id} onPress={() => setSchoolId(school.id)} />)}
        </View>
        {schools.loading && <Text style={s.note}>Đang tải danh sách trường…</Text>}
        {!!schools.error && <Pressable accessibilityRole="button" onPress={schools.refresh}><Text style={s.note}>Tải lại danh sách trường</Text></Pressable>}
        {schools.data && !options.length && <Text style={s.note}>{term ? 'Không tìm thấy trường phù hợp' : 'Chưa có trường trong danh mục khu vực này'}</Text>}
      </View>
    </>}
  </FilterSheet>;
}

export function DiscoverySortMenu({ value, onClose, onSelect }: {
  value: Filters['sort']; onClose: () => void; onSelect: (sort: Filters['sort']) => void;
}) {
  return <FilterSheet title="Sắp xếp theo" onClose={onClose}>
    <View style={s.choices}>
      {discoverySorts.map(([id, label]) => <Choice key={id} label={label} selected={id === value} onPress={() => onSelect(id)} />)}
    </View>
  </FilterSheet>;
}

function FilterSheet({ title, onClose, onClear, children, footer }: {
  title: string; onClose: () => void; onClear?: () => void; children: ReactNode; footer?: ReactNode;
}) {
  return <Modal animationType="slide" transparent visible onRequestClose={onClose}>
    <View style={s.overlay}>
      <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
      <SafeAreaView edges={['bottom']} accessibilityViewIsModal style={s.sheet}>
        <View style={s.header}>
          <View style={s.handle} />
          <View style={s.heading}>
            <Text accessibilityRole="header" style={s.title}>{title}</Text>
            {onClear && <Pressable accessibilityRole="button" onPress={onClear} style={s.clearButton}>
              <Text style={s.clearText}>Xóa bộ lọc</Text>
            </Pressable>}
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng bảng" onPress={onClose} style={s.close}>
              <Ionicons name="close-outline" size={23} color={palette.primaryHover} />
            </Pressable>
          </View>
        </View>
        <ScrollView key={title} keyboardShouldPersistTaps="handled" style={s.scroll} contentContainerStyle={s.content}>
          {children}
        </ScrollView>
        {footer}
      </SafeAreaView>
    </View>
  </Modal>;
}

function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <View style={s.search}>
    <Ionicons name="search-outline" size={17} color={palette.muted} />
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={label}
      placeholderTextColor={palette.muted} style={s.input} autoCorrect={false} />
    {!!value && <Pressable accessibilityRole="button" accessibilityLabel={'Xóa ' + label.toLowerCase()} onPress={() => onChange('')}>
      <Ionicons name="close-outline" size={19} color={palette.muted} />
    </Pressable>}
  </View>;
}

function OptionRow({ label, icon, selected, onPress }: {
  label: string; icon: 'school-outline' | 'location-outline'; selected: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}
    aria-pressed={selected} onPress={onPress}
    style={({ pressed }) => [s.optionRow, selected && s.optionSelected, pressed && s.optionPressed]}>
    <Ionicons name={icon} size={17} color={selected ? palette.railHover : palette.muted} />
    <Text style={[s.optionLabel, selected && s.optionLabelSelected]}>{label}</Text>
    {selected && <Ionicons name="checkmark" size={18} color={palette.railHover} />}
  </Pressable>;
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} aria-pressed={selected} onPress={onPress}
    style={[s.choice, selected && s.choiceSelected]}>
    {selected && <Ionicons name="checkmark" size={15} color="#fff" />}
    <Text style={[s.choiceText, selected && s.choiceTextSelected]}>{label}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: '#192E4890' },
  sheet: { width: '100%', maxWidth: 640, maxHeight: '94%', borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#fff', overflow: 'hidden' },
  header: { gap: 10, paddingHorizontal: 17, paddingTop: 9, paddingBottom: 9, borderBottomWidth: 1, borderColor: palette.line },
  handle: { alignSelf: 'center', backgroundColor: palette.railHover, width: 36, height: 4, borderRadius: 4 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 7 },
  title: { flex: 1, fontSize: 22, fontWeight: '700', color: palette.ink },
  clearButton: { backgroundColor: palette.tint, paddingHorizontal: 8, paddingVertical: 7, borderRadius: 12 },
  clearText: { color: palette.primaryHover, fontSize: 12, fontWeight: '700' },
  close: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: palette.tint },
  scroll: { flexShrink: 1, minHeight: 0 },
  content: { padding: 16, gap: 14 },
  group: { gap: 9 },
  groupTitle: { color: palette.ink, fontSize: 15, fontWeight: '700' },
  regionButton: { minHeight: 42, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 7,
    borderWidth: 1, borderColor: palette.primary, borderRadius: 10, backgroundColor: palette.selected },
  optionList: { padding: 5, borderWidth: 1, borderColor: palette.line, borderRadius: 13, backgroundColor: '#fff' },
  optionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 42, paddingHorizontal: 10,
    paddingVertical: 7, gap: 9, borderRadius: 8 },
  optionSelected: { backgroundColor: palette.primaryHover },
  optionPressed: { opacity: 0.78 },
  optionLabel: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: '600' },
  optionLabelSelected: { color: '#fff', fontWeight: '600' },
  regionName: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: '700' },
  search: { minHeight: 41, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10,
    borderWidth: 1, borderColor: palette.line, borderRadius: 9, backgroundColor: palette.search },
  input: { flex: 1, minHeight: 38, color: palette.ink, fontSize: 13 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 35, paddingHorizontal: 11,
    paddingVertical: 5, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.tint },
  choiceSelected: { backgroundColor: palette.primaryHover, borderColor: palette.primaryHover },
  choiceText: { color: palette.primaryHover, fontSize: 13, flexShrink: 1 },
  choiceTextSelected: { color: '#fff', fontWeight: '700' },
  note: { color: palette.muted, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10, padding: 13, borderTopWidth: 1, borderColor: palette.line },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12, minHeight: 45 },
  reset: { backgroundColor: palette.tint },
  apply: { backgroundColor: palette.accent },
  disabled: { opacity: 0.57 },
  resetText: { color: palette.primaryHover, fontWeight: '700' },
  applyText: { color: palette.onAccent, fontWeight: '600' },
});
