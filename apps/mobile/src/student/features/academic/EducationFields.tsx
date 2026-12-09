import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  academicRegions, customSchoolId, type AcademicMajor, type AcademicSchool, type EducationSelection,
} from '../../../../../../packages/contracts';
import { requestApi } from '../../../services/api';

export type EducationDraft = EducationSelection & { region: string };
export const emptyEducation: EducationDraft = { region: '', schoolId: '' };

function useCatalog<T>(path: string) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ path: string; attempt: number; rows?: T[]; error?: string }>();
  useEffect(() => {
    if (!path) return;
    let active = true;
    void requestApi<T[]>(path).then(rows => {
      if (active) setResponse({ path, attempt, rows });
    }).catch(error => {
      if (active) setResponse({ path, attempt, error: error instanceof Error ? error.message : 'Không thể kết nối máy chủ.' });
    });
    return () => { active = false; };
  }, [path, attempt]);
  const current = response?.path === path && response.attempt === attempt ? response : undefined;
  return { rows: current?.rows ?? [], loading: !!path && !current, error: current?.error, retry: () => setAttempt(value => value + 1) };
}

export function EducationFields({ value, change, appearance }: {
  value: EducationDraft; change: (value: EducationDraft) => void; appearance?: 'site';
}) {
  const schools = useCatalog<AcademicSchool>(value.region ? '/schools?region=' + encodeURIComponent(value.region) : '');
  const majors = useCatalog<AcademicMajor>(value.schoolId && value.schoolId !== customSchoolId ? '/schools/' + encodeURIComponent(value.schoolId) + '/majors' : '');
  const options = majors.rows.find(item => item.id === value.majorId)?.specializations ?? [];
  const site = appearance === 'site';
  const selectedRegion = academicRegions.find(region => region.id === value.region);
  const customSchool = value.schoolId === customSchoolId;
  const quickRegions = ['da-nang', 'tp-ho-chi-minh', 'ha-noi']
    .flatMap(id => academicRegions.filter(region => region.id === id));
  const chooseRegion = (region: string) => { if (region !== value.region) change({ region, schoolId: '' }); };
  const chooseSchool = (schoolId: string) => { if (schoolId !== value.schoolId) change({ region: value.region, schoolId }); };
  const chooseMajor = (majorId: string) => {
    if (majorId !== value.majorId) change({ region: value.region, schoolId: value.schoolId, majorId });
  };
  const schoolsWithCustom = [...schools.rows, { id: customSchoolId, name: 'Nhập tên trường khác' }];
  return <View style={s.fields}>
    <View style={site && s.card}>
      {site && <>
        <View style={s.row}><Ionicons name="location-outline" size={17} color="#1B7F5A" />
          <Text style={s.cardTitle}>1. Khu vực giao dịch &amp; Cộng đồng</Text></View>
        <View style={s.regionGrid}>{quickRegions.map(region => <Pressable key={region.id}
          accessibilityRole="button" accessibilityState={{ selected: region.id === value.region }} onPress={() => chooseRegion(region.id)}
          style={[s.region, region.id === value.region && s.regionOn]}>
          <Text style={[s.regionLabel, region.id === value.region && s.regionLabelOn]}>{region.name}</Text>
        </Pressable>)}</View>
      </>}
      <Choice label="Khu vực" hideLabel={site} items={academicRegions} value={value.region} choose={chooseRegion}
        selectionLabel={site && (!selectedRegion || quickRegions.some(region => region.id === value.region)) ? 'Xem tất cả tỉnh/thành' : undefined} />
    </View>
    <View style={[s.fields, site && s.card]}>
      {site && <View style={s.row}>
        <Text style={s.cardTitle}>2. Trường học{selectedRegion ? ' (' + selectedRegion.name + ')' : ''}</Text>
        {!!value.region && <Pressable accessibilityRole="button" onPress={() => chooseSchool(customSchool ? '' : customSchoolId)}>
          <Text style={s.link}>{customSchool ? 'Chọn từ danh sách' : '+ Tự nhập tên trường'}</Text>
        </Pressable>}
      </View>}
      {(!site || !customSchool) && <Choice label="Trường / cơ sở" hideLabel={site} items={site ? schools.rows : schoolsWithCustom}
        value={value.schoolId} disabled={!value.region || (site && !schools.rows.length)} choose={chooseSchool} />}
      <CatalogStatus label="danh sách trường" {...schools} />
      {customSchool && <TextInput accessibilityLabel="Tên trường" placeholder="Nhập tên trường đại học / cao đẳng" maxLength={120}
        value={value.customSchool || ''} onChangeText={customSchool => change({ ...value, customSchool })} style={s.search} />}
    </View>
    <View style={[s.fields, site && s.card]}>
      {site && <Text style={s.cardTitle}>3. Ngành học</Text>}
      {(!site || !value.schoolId || !!majors.rows.length) && <Choice label="Ngành học" hideLabel={site} items={majors.rows}
        value={value.majorId} disabled={!value.schoolId || !majors.rows.length} choose={chooseMajor} />}
      <CatalogStatus label="danh sách ngành" {...majors} />
      {!!value.schoolId && !majors.loading && !majors.error && !majors.rows.length &&
        <TextInput accessibilityLabel="Tên ngành học" placeholder="Tên ngành học" maxLength={120}
          value={value.customMajor || ''} onChangeText={customMajor => change({ ...value, customMajor })} style={s.search} />}
      {!!options.length && <Choice label="Chuyên ngành (nếu có)" items={options} value={value.specializationId}
        clearable choose={specializationId => change({ ...value, specializationId: specializationId || undefined })} />}
    </View>
  </View>;
}

function CatalogStatus({ label, loading, error, retry }: { label: string; loading: boolean; error?: string; retry: () => void }) {
  if (loading) return <Text style={s.hint}>Đang tải {label}…</Text>;
  if (!error) return null;
  return <View>
    <Text accessibilityRole="alert" style={s.error}>{error}</Text>
    <Pressable accessibilityRole="button" onPress={retry}>
      <Text style={s.link}>Tải lại {label}</Text>
    </Pressable>
  </View>;
}

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');

function Choice({ label, items, value, choose, disabled, clearable, hideLabel, selectionLabel }: {
  label: string; items: readonly { id: string; name: string }[]; value?: string; choose: (id: string) => void;
  disabled?: boolean; clearable?: boolean; hideLabel?: boolean; selectionLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (disabled) { setOpen(false); setQuery(''); }
  }, [disabled]);
  const matches = items.filter(item => normalize(item.name).includes(normalize(query.trim())));
  function pick(id: string) {
    choose(id);
    setOpen(false);
    setQuery('');
  }
  return <View style={s.field}>
    {!hideLabel && <Text style={s.label}>{label}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open, disabled }}
      disabled={disabled} onPress={() => { setOpen(active => !active); setQuery(''); }} style={[s.trigger, disabled && s.disabled]}>
      <Text style={s.text}>{selectionLabel || items.find(item => item.id === value)?.name || 'Chọn ' + label.toLowerCase()}</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={17} color="#1B7F5A" />
    </Pressable>
    {open && !disabled && <View style={s.options}>
      {items.length > 8 && <TextInput accessibilityLabel={'Tìm ' + label.toLowerCase()} placeholder={'Tìm ' + label.toLowerCase()}
        value={query} onChangeText={setQuery} style={s.search} />}
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={s.optionList}>
      {clearable && <Pressable accessibilityRole="button" onPress={() => pick('')} style={s.option}><Text style={s.hint}>Bỏ chọn chuyên ngành</Text></Pressable>}
      {matches.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: value === item.id }}
        onPress={() => pick(item.id)} style={[s.option, item.id === value && s.selected]}><Text style={s.text}>{item.name}</Text>
        {item.id === value && <Ionicons name="checkmark" size={17} color="#1B7F5A" />}
      </Pressable>)}
      {!matches.length && <Text style={s.option}>Không tìm thấy kết quả</Text>}
      </ScrollView>
    </View>}
  </View>;
}

const s = StyleSheet.create({
  regionGrid: { flexDirection: 'row', gap: 6 },
  region: { flex: 1, minHeight: 38, padding: 7, justifyContent: 'center', backgroundColor: '#F7FAF8',
    borderRadius: 11, borderWidth: 1, borderColor: '#DCE8E1' },
  regionOn: { backgroundColor: '#1B7F5A', borderColor: '#1B7F5A' },
  regionLabel: { color: '#0F3D2E', fontWeight: '700', fontSize: 12, textAlign: 'center' },
  regionLabelOn: { color: '#fff' },
  card: { padding: 12, gap: 8, borderRadius: 16, backgroundColor: '#fff', borderColor: '#E2ECE7', borderWidth: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  cardTitle: { color: '#10241B', fontSize: 14, fontWeight: '700', flexGrow: 1 },
  link: { color: '#1B7F5A', fontSize: 12, fontWeight: '700', paddingVertical: 4 },
  fields: { gap: 10 },
  field: { gap: 5 },
  label: { fontSize: 13, fontWeight: '700', color: '#0F3D2E' },
  hint: { fontSize: 12, color: '#526579' },
  error: { fontSize: 13, color: '#a72b29' },
  trigger: { minHeight: 46, borderRadius: 15, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row',
    gap: 10, alignItems: 'center', backgroundColor: '#F1F6F3' },
  disabled: { opacity: 0.55 },
  text: { flex: 1, fontSize: 14, color: '#0F3D2E' },
  options: { borderWidth: 1, borderColor: '#DCE8E1', borderRadius: 12, overflow: 'hidden', backgroundColor: '#fff' },
  selected: { backgroundColor: '#E6F4EE' },
  optionList: { maxHeight: 246 },
  option: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#F1F6F3' },
  search: { margin: 8, paddingHorizontal: 10, minHeight: 38, borderRadius: 8, backgroundColor: '#F1F6F3', color: '#0F3D2E' },
});
