import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { listingLabels, type Listing } from '../../../../../../packages/contracts';
import type { Appointment } from '../../../../../../packages/contracts/appointment';
import type { Api } from '../../../services/api';
import { BookCover, PanelGradient } from '../../ui';
import { styles } from '../../styles';
import { price } from '../../models';
import { useFeature } from '../network/useFeature';
import { AppointmentPicker } from './AppointmentPicker';

const suggestions = ['Thư viện trường', 'Cổng chính', 'Căng tin khu A'];
type PickupPlace = { _id: string; name: string; address: string; kind: string; demo: boolean };

export function AppointmentForm({ doc, api, place, pickup, appointment, onPlace, onTime }: {
  doc: Listing; api: Api; place: string; pickup: string; appointment: Appointment | null;
  onPlace: (place: string, pickup?: string) => void; onTime: (appointment: Appointment) => void;
}) {
  const places = useFeature<PickupPlace[]>(api, '/handoff/places');
  const selected = places.data?.find(item => item._id === pickup);
  const sample = /^\[Mẫu\] (.+) · (\d+)$/.exec(doc.title);
  const cash = doc.type === 'sale';
  const gifted = doc.type === 'gift';

  return <>
    <View style={s.book}>
      <PanelGradient from="#0F3D2E" to="#165840" />
      <View style={s.bookTop}>
        <BookCover doc={doc} />
        <View style={styles.flex}>
          <Text style={s.tag}>{listingLabels[doc.type]}</Text>
          <Text style={s.title}>{sample?.[1] ?? doc.title}</Text>
          <Text style={s.author}>{[doc.owner?.name, doc.owner?.school].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      <View style={s.priceRow}>
        <Ionicons name={cash ? 'cash-outline' : gifted ? 'gift-outline' : 'star-outline'} size={18} color="#D8EBE1" />
        <Text style={[s.author, styles.flex]}>{cash ? 'Trả tiền khi nhận' : gifted ? 'Nhận tài liệu miễn phí' : 'Giữ điểm khi chốt lịch'}</Text>
        <Text style={s.price}>{price(doc)}</Text>
      </View>
    </View>

    <View style={s.section}>
      <SectionHeading number="1" label="Điểm hẹn" />
      <View style={s.placeField}>
        <Ionicons name="location-outline" size={21} color="#597369" />
        <TextInput accessibilityLabel="Điểm hẹn" value={place} onChangeText={value => onPlace(value)} maxLength={160}
          placeholder="Nhập nơi gặp mặt" placeholderTextColor="#657971" style={s.input} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.chips}>
        {suggestions.map(item => <PlaceChip key={item} label={item} active={!pickup && place === item} onPress={() => onPlace(item)} />)}
        {places.data?.map(item => <PlaceChip key={item._id} label={item.kind === 'locker' ? 'Smart Locker · ' + item.name : item.name}
          active={pickup === item._id} onPress={() => onPlace(item.name, item._id)} />)}
      </ScrollView>
      {selected && <Text style={styles.small}>{selected.address}{selected.demo ? ' · Mô phỏng' : ''}{selected.kind === 'locker' ? ' · Gặp mặt và quét QR trao tay' : ''}</Text>}
    </View>

    <View style={s.section}>
      <SectionHeading number="2" label="Thời gian" />
      <AppointmentPicker value={appointment} onChange={onTime} />
      {doc.type === 'points' && <Text style={styles.small}>Hoàn điểm khi hủy trước lúc giao nhận.</Text>}
    </View>
  </>;
}

export function AppointmentSubmit({ ready, busy, onSubmit }: { ready: boolean; busy: boolean; onSubmit: () => void }) {
  const disabled = !ready || busy;
  return <View style={styles.siteFooter}>
    <View style={[styles.siteFooterInner, s.footer]}>
      <Pressable accessibilityRole="button" disabled={disabled} onPress={onSubmit} style={[styles.button, s.submit, disabled && s.disabledSubmit]}>
        <Text style={[styles.bold, styles.primaryText, disabled && s.disabledLabel]}>
          {busy ? 'Đang gửi yêu cầu…' : 'Gửi yêu cầu đặt hẹn'}
        </Text>
      </Pressable>
      {!ready && <Text style={s.hint}>Chọn điểm hẹn và thời gian để tiếp tục</Text>}
    </View>
  </View>;
}

function SectionHeading({ number, label }: { number: string; label: string }) {
  return <View style={s.sectionHeading}>
    <Text style={s.number} aria-hidden>{number}</Text>
    <Text accessibilityRole="header" style={styles.bold}>{label}</Text>
  </View>;
}

function PlaceChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
    style={[s.chip, active && s.activeChip]}><Text style={s.chipText}>{label}</Text></Pressable>;
}

const s = StyleSheet.create({
  book: { padding: 14, gap: 13, borderRadius: 20, backgroundColor: '#0F3D2E', overflow: 'hidden' },
  bookTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tag: { alignSelf: 'flex-start', backgroundColor: '#E59A2430', color: '#FAD77D', paddingVertical: 3, paddingHorizontal: 8,
    fontSize: 11, lineHeight: 14, fontWeight: '800', borderRadius: 8, marginBottom: 4 },
  title: { color: '#fff', fontSize: 17, lineHeight: 22, fontWeight: '800' },
  author: { color: '#D1E5DB', fontSize: 13, lineHeight: 18, marginTop: 3 },
  priceRow: { borderTopWidth: 1, borderColor: '#ffffff30', paddingTop: 10, flexDirection: 'row', alignItems: 'center', gap: 7 },
  price: { color: '#FAD174', fontSize: 20, fontWeight: '900' },
  section: { gap: 10, paddingTop: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  number: { backgroundColor: '#0F3D2E', width: 21, height: 21, lineHeight: 21, borderRadius: 11,
    textAlign: 'center', overflow: 'hidden', color: '#fff', fontWeight: '700', fontSize: 12 },
  placeField: { minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: '#D6E5DD', backgroundColor: '#fff',
    paddingHorizontal: 12, gap: 8, alignItems: 'center', flexDirection: 'row' },
  input: { flex: 1, minWidth: 0, minHeight: 48, color: '#10241B', fontSize: 15 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  chip: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, borderColor: '#D6E5DD', borderWidth: 1, backgroundColor: '#fff' },
  activeChip: { borderColor: '#1B7F5A', backgroundColor: '#E6F4EE' },
  chipText: { color: '#184437', fontSize: 12, fontWeight: '700' },
  footer: { gap: 7 },
  submit: { minHeight: 48 },
  disabledSubmit: { backgroundColor: '#D5E1DA' },
  disabledLabel: { color: '#496557' },
  hint: { textAlign: 'center', fontSize: 12, color: '#526B5F' },
});
