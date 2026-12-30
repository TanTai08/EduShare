// Chọn khu vực, trường và ngành học trên biểu mẫu sinh viên.
import { palette } from '../../palette';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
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

export function EducationFields({ value, change, onReadyChange, compact = false, identity }: {
  value: EducationDraft; change: (value: EducationDraft) => void; onReadyChange?: (ready: boolean) => void;
  compact?: boolean; identity?: ReactNode;
}) {
  const schools = useCatalog<AcademicSchool>(value.region ? '/schools?region=' + encodeURIComponent(value.region) : '');
  const [enterMajor, setEnterMajor] = useState(false);
  const customSchool = value.schoolId === customSchoolId;
  const majors = useCatalog<AcademicMajor>(value.schoolId && !customSchool ? '/schools/' + encodeURIComponent(value.schoolId) + '/majors' : '');
  const selectedRegion = academicRegions.find(region => region.id === value.region);
  const selectedMajor = majors.rows.find(item => item.id === value.majorId);
  const options = selectedMajor?.specializations ?? [];
  const hasSchool = schools.rows.some(school => school.id === value.schoolId);
  const canEnterMajor = customSchool || (hasSchool && !majors.loading && !majors.error &&
    (enterMajor || !!value.customMajor || !majors.rows.length));
  const ready = !!selectedRegion && (customSchool
    ? !!value.customSchool?.trim() && !!value.customMajor?.trim()
    : hasSchool && !majors.loading && !majors.error && (!!selectedMajor || (canEnterMajor && !!value.customMajor?.trim())));
  useEffect(() => { onReadyChange?.(ready); }, [ready, onReadyChange]);

  const chooseRegion = (region: string) => {
    if (region === value.region) return;
    setEnterMajor(false);
    change({ region, schoolId: '' });
  };
  const chooseSchool = (schoolId: string) => {
    if (schoolId === value.schoolId) return;
    setEnterMajor(false);
    change({ region: value.region, schoolId });
  };
  const chooseMajor = (majorId: string) => {
    if (majorId !== value.majorId) change({ region: value.region, schoolId: value.schoolId, majorId });
  };

  const regionFields = <View style={s.group}>
    <View style={s.row}><Ionicons name="location-outline" size={17} color={palette.primary} />
      <Text style={s.cardTitle}>{compact ? 'Tỉnh / Thành phố' : 'Khu vực (Tỉnh/Thành)'}</Text></View>
    <Choice label="Khu vực" placeholder="Chọn tỉnh hoặc thành phố" items={academicRegions} value={value.region} choose={chooseRegion} />
  </View>;
  const schoolFields = <View style={s.group}>
    <View style={s.row}>
      <Ionicons name="business-outline" size={17} color={palette.primary} />
      <Text style={s.cardTitle}>Trường học{!compact && selectedRegion ? ' · ' + selectedRegion.name : ''}</Text>
    </View>
    {!customSchool && <Choice key={value.region} label="Trường / cơ sở" placeholder="Chọn trường hoặc cơ sở"
      items={schools.rows} value={value.schoolId} disabled={!schools.rows.length || schools.loading || !!schools.error}
      choose={chooseSchool} />}
    {!selectedRegion && <Text style={s.hint}>Chọn tỉnh hoặc thành phố để xem danh sách trường.</Text>}
    {!customSchool && <CatalogStatus label="danh sách trường" {...schools} />}
    {!customSchool && selectedRegion && !schools.loading && !schools.error && !schools.rows.length &&
      <Text style={s.hint}>Danh mục hiện chưa có trường ở {selectedRegion.name}.</Text>}
    {customSchool && <TextInput accessibilityLabel="Tên trường" placeholder="Nhập tên trường đại học / cao đẳng"
      maxLength={120} value={value.customSchool || ''} onChangeText={customSchool => change({ ...value, customSchool })} style={s.search} />}
    {!!selectedRegion && <Pressable accessibilityRole="button" onPress={() => chooseSchool(customSchool ? '' : customSchoolId)}>
      <Text style={s.link}>{customSchool ? 'Chọn từ danh sách' : '+ Tự nhập tên trường'}</Text>
    </Pressable>}
  </View>;
  const majorFields = <View style={s.group}>
    <View style={s.row}><Ionicons name="school-outline" size={17} color={palette.primary} />
      <Text style={s.cardTitle}>Ngành học</Text></View>
    {!canEnterMajor && <Choice key={value.schoolId} label="Ngành học" placeholder="Chọn ngành của trường"
      items={majors.rows} value={value.majorId} disabled={!majors.rows.length || majors.loading || !!majors.error} choose={chooseMajor} />}
    {!value.schoolId && <Text style={s.hint}>Chọn trường để xem các ngành đang có trong danh mục.</Text>}
    <CatalogStatus label="danh sách ngành" {...majors} />
    {canEnterMajor && <TextInput accessibilityLabel="Tên ngành học" placeholder="Nhập tên ngành học" maxLength={120}
      value={value.customMajor || ''} onChangeText={customMajor => change({ ...value, customMajor })} style={s.search} />}
    {hasSchool && !!majors.rows.length && <Pressable accessibilityRole="button" onPress={() => {
      setEnterMajor(!canEnterMajor);
      change({ region: value.region, schoolId: value.schoolId });
    }}><Text style={s.link}>{canEnterMajor ? 'Chọn ngành từ danh sách' : '+ Tự nhập tên ngành'}</Text></Pressable>}
    {!!options.length && <Choice key={value.majorId} label="Chuyên ngành (nếu có)" showLabel
      placeholder="Chọn chuyên ngành" items={options} value={value.specializationId}
      clearable choose={specializationId => change({ ...value, specializationId: specializationId || undefined })} />}
  </View>;
  return <View style={s.fields}>
    <View style={compact ? s.personal : s.card}>
      {compact && <Text style={s.section}>Thông tin cá nhân</Text>}
      {identity}{regionFields}</View>
    <View style={compact ? s.study : s.card}>
      {compact && <Text style={s.section}>Thông tin học tập</Text>}
      {schoolFields}{compact && majorFields}</View>
    {!compact && <View style={s.card}>{majorFields}</View>}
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

function Choice({ label, placeholder, items, value, choose, disabled, clearable, showLabel }: {
  label: string; placeholder: string; items: readonly { id: string; name: string }[]; value?: string; choose: (id: string) => void;
  disabled?: boolean; clearable?: boolean; showLabel?: boolean;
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
    {showLabel && <Text style={s.label}>{label}</Text>}
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open, disabled }}
      disabled={disabled} onPress={() => { setOpen(active => !active); setQuery(''); }} style={[s.trigger, disabled && s.disabled]}>
      <Text style={s.text}>{items.find(item => item.id === value)?.name || placeholder}</Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={17} color={palette.primary} />
    </Pressable>
    {open && !disabled && <View style={s.options}>
      {items.length > 1 && <TextInput accessibilityLabel={'Tìm ' + label.toLowerCase()} placeholder={'Tìm ' + label.toLowerCase()}
        value={query} onChangeText={setQuery} style={s.search} />}
      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={s.optionList}>
      {clearable && <Pressable accessibilityRole="button" onPress={() => pick('')} style={s.option}><Text style={s.hint}>Bỏ chọn chuyên ngành</Text></Pressable>}
      {matches.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: value === item.id }}
        onPress={() => pick(item.id)} style={[s.option, item.id === value && s.selected]}><Text style={s.text}>{item.name}</Text>
        {item.id === value && <Ionicons name="checkmark" size={17} color={palette.primary} />}
      </Pressable>)}
      {!matches.length && <Text style={s.option}>Không tìm thấy kết quả</Text>}
      </ScrollView>
    </View>}
  </View>;
}

const s = StyleSheet.create({
  section: { color: palette.ink, fontSize: 17, fontWeight: '600' },
  personal: { gap: 11, paddingBottom: 16, borderBottomWidth: 1, borderColor: palette.line },
  study: { gap: 11 },
  card: { padding: 12, gap: 8, borderRadius: 16, backgroundColor: '#fff', borderColor: palette.line, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cardTitle: { color: palette.ink, fontSize: 14, fontWeight: '700', flexShrink: 1 },
  link: { color: palette.primary, fontSize: 12, fontWeight: '700', paddingVertical: 4 },
  fields: { gap: 10 },
  group: { gap: 7 },
  field: { gap: 5 },
  label: { fontSize: 13, fontWeight: '700', color: palette.ink },
  hint: { fontSize: 12, color: '#526579' },
  error: { fontSize: 13, color: '#a72b29' },
  trigger: { minHeight: 46, borderRadius: 15, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row',
    gap: 10, alignItems: 'center', backgroundColor: palette.tint },
  disabled: { opacity: 0.55 },
  text: { flex: 1, fontSize: 14, color: palette.ink },
  options: { borderWidth: 1, borderColor: palette.line, borderRadius: 12, overflow: 'hidden', backgroundColor: '#fff' },
  selected: { backgroundColor: palette.tint },
  optionList: { maxHeight: 246 },
  option: { minHeight: 42, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.tint },
  search: { margin: 8, paddingHorizontal: 10, minHeight: 38, borderRadius: 8, backgroundColor: palette.tint, color: palette.ink },
});
