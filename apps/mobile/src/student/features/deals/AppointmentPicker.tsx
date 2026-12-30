// Chọn ngày và giờ hẹn giao nhận.
import { palette } from '../../palette';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { Text } from '../../../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { styles } from '../../styles';
import {
  appointmentAt, appointmentTimestamp, formatAppointment, minuteMs, nextAppointment, pastAppointmentMessage,
  twoDigits, type Appointment,
} from '../../../../../../packages/contracts/appointment';
import { monthDays, shiftMonth, type CalendarMonth } from './appointment';

const wheelStep = 54;
const presets = [8, 12, 15, 18];
const week = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const hours = Array.from({ length: 24 }, (_, index) => index);
const minutes = Array.from({ length: 60 }, (_, index) => index);

const weekday = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', timeZone: 'Asia/Ho_Chi_Minh' });

function appointmentSummary(value: Appointment) {
  const { day, month, year, hour, minute } = value;
  const name = weekday.format(appointmentTimestamp(value));
  return `${name}, ${twoDigits(day)}/${twoDigits(month + 1)}/${year} · ${twoDigits(hour)}:${twoDigits(minute)}`;
}

export function AppointmentPicker({ value, onChange }: { value: Appointment | null; onChange: (value: Appointment) => void }) {
  const [draft, setDraft] = useState<Appointment | null>(null);
  const [month, setMonth] = useState<CalendarMonth>(() => appointmentAt(Date.now()));
  const [clock, setClock] = useState(Date.now);
  const wide = useWindowDimensions().width >= 600;
  const [hourMoving, setHourMoving] = useState(false);
  const [minuteMoving, setMinuteMoving] = useState(false);
  const isOpen = draft !== null;
  const today = appointmentAt(clock);
  const canGoBack = month.year * 12 + month.month > today.year * 12 + today.month;
  const expired = draft !== null && appointmentTimestamp(draft) <= clock;
  const close = () => setDraft(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => setClock(current => {
      const now = Date.now();
      return Math.floor(now / minuteMs) === Math.floor(current / minuteMs) ? current : now;
    }), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);

  function open() {
    const now = Date.now();
    const initial = value && appointmentTimestamp(value) > now ? value : nextAppointment(now);
    setClock(now);
    setMonth({ year: initial.year, month: initial.month });
    setHourMoving(false);
    setMinuteMoving(false);
    setDraft(initial);
  }

  function selectDay(day: number) {
    if (!draft) return;
    const now = Date.now();
    const date = { ...draft, ...month, day };
    setClock(now);
    if (appointmentTimestamp({ ...date, hour: 23, minute: 59 }) <= now) return;
    setDraft(appointmentTimestamp(date) > now ? date : nextAppointment(now));
  }

  function selectHour(hour: number) {
    if (!draft) return;
    const now = Date.now();
    const time = { ...draft, hour };
    setClock(now);
    if (appointmentTimestamp({ ...time, minute: 59 }) <= now) return;
    setDraft(appointmentTimestamp(time) > now ? time : nextAppointment(now));
  }

  function selectMinute(minute: number) {
    if (!draft) return;
    const now = Date.now();
    const time = { ...draft, minute };
    setClock(now);
    if (appointmentTimestamp(time) > now) setDraft(time);
  }

  function confirm() {
    if (!draft) return;
    const now = Date.now();
    if (appointmentTimestamp(draft) <= now) {
      setClock(now);
      return;
    }
    onChange(draft);
    close();
  }

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Chọn ngày và giờ hẹn"
      accessibilityValue={value ? { text: formatAppointment(value) } : undefined} onPress={open}
      style={s.trigger}>
      <View style={s.calendarIcon}><Ionicons name="calendar-outline" size={21} color={palette.ink} /></View>
      <View style={styles.flex}>
        <Text style={s.value}>{value ? formatAppointment(value) : 'Chọn ngày và giờ'}</Text>
        <Text style={styles.small}>Người bán sẽ xác nhận lịch hẹn</Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={palette.muted} />
    </Pressable>
    {draft && <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={[s.overlay, wide && {justifyContent:'center'}]}>
        <Pressable aria-hidden importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={close} />
        <SafeAreaView edges={['bottom']} style={[s.sheet, wide && {borderRadius:20}]} accessibilityViewIsModal>
          {!wide && <View style={s.handle} />}
          <View style={[s.header, wide && {paddingTop:18}]}>
            <View style={s.headerIcon}><Ionicons name="calendar-outline" size={18} /></View>
            <Text accessibilityRole="header" style={[s.title, styles.flex]}>Chọn thời gian hẹn</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng bộ chọn lịch" onPress={close} style={[s.iconButton, s.close]}>
              <Ionicons name="close" size={20} color={palette.ink} />
            </Pressable>
          </View>
          <ScrollView style={s.body} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
            <View style={s.monthHeader}>
              <Text accessibilityLiveRegion="polite" style={s.month}>Tháng {month.month + 1}, {month.year}</Text>
              <View style={s.monthButtons}>
                <Pressable accessibilityRole="button" accessibilityLabel="Tháng trước"
                  disabled={!canGoBack} onPress={() => setMonth(current => shiftMonth(current, -1))}
                  style={[s.iconButton, !canGoBack && s.disabled]}>
                  <Ionicons name="chevron-back" size={17} color={palette.ink} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Tháng sau" onPress={() => setMonth(current => shiftMonth(current, 1))} style={s.iconButton}>
                  <Ionicons name="chevron-forward" size={17} color={palette.ink} />
                </Pressable>
              </View>
            </View>
            <View style={s.grid}>
              {week.map((label, index) => <View key={label} style={s.weekCell}>
                <Text style={[s.weekday, index === 6 && s.sunday]}>{label}</Text></View>)}
              {monthDays(month).map((day, index) => {
                if (day === null) return <View key={'empty-' + index} style={s.cell} />;
                const disabled = appointmentTimestamp({ ...month, day, hour: 23, minute: 59 }) <= clock;
                const selected = !disabled && day === draft.day && month.month === draft.month && month.year === draft.year;
                return <View key={day} style={s.cell}>
                  <Pressable accessibilityRole="button" accessibilityLabel={day + '/' + (month.month + 1) + '/' + month.year}
                    aria-pressed={selected}
                    accessibilityState={{ selected, disabled }} disabled={disabled} onPress={() => selectDay(day)}
                    style={[s.day, selected && s.selected]}>
                    <Text style={[s.dayNumber, selected && s.selectedNumber, disabled && s.disabled]}>{day}</Text>
                  </Pressable>
                </View>;
              })}
            </View>
            <View style={s.timeHeader}>
              <Ionicons name="time-outline" size={18} />
              <Text style={[styles.flex,s.timeTitle]}>Giờ hẹn</Text>
              <Ionicons name="globe-outline" size={14} color={palette.muted} />
              <Text style={s.zone}>Giờ Việt Nam</Text>
            </View>
            <View style={s.timeRow}>
              <TimeWheel setMoving={setHourMoving} label="Giờ" options={hours} value={draft.hour}
                disabled={hour => appointmentTimestamp({ ...draft, hour, minute: 59 }) <= clock} onChange={selectHour} />
              <Text aria-hidden style={s.colon}>:</Text>
              <TimeWheel setMoving={setMinuteMoving} label="Phút" options={minutes} value={draft.minute}
                disabled={minute => appointmentTimestamp({ ...draft, minute }) <= clock} onChange={selectMinute} />
            </View>
            <View style={s.shortcuts}>
              {presets.map(hour => {
                const time = {...draft, hour, minute: 0};
                const unavailable = appointmentTimestamp(time) <= clock;
                const active = draft.hour === hour && draft.minute === 0 && !unavailable;
                const label = twoDigits(hour) + ':00';
                return <Pressable key={hour} accessibilityRole="button" accessibilityLabel={label}
                  accessibilityState={{selected: active, disabled: unavailable}} disabled={unavailable}
                  style={[s.shortcut, active && s.highlight, unavailable && s.disabled]}
                  onPress={() => { if (appointmentTimestamp(time) > Date.now()) setDraft(time); }}>
                  <Text style={s.shortcutText}>{label}</Text>
                </Pressable>;
              })}
            </View>
          </ScrollView>
          <View style={s.footer}>
            <Text accessibilityLiveRegion="polite" style={s.summary}>{appointmentSummary(draft)}</Text>
            {expired && <Text accessibilityRole="alert" style={styles.notice}>{pastAppointmentMessage}</Text>}
            <Pressable accessibilityRole="button" accessibilityLabel="Xác nhận giờ hẹn" onPress={confirm}
              disabled={expired || hourMoving || minuteMoving} style={[styles.button,s.confirm,expired && s.disabled]}>
              <Ionicons name="checkmark" size={19} /><Text style={s.timeTitle}>Xác nhận giờ hẹn</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    </Modal>}
  </>;
}

function TimeWheel({ label, options, value, disabled, onChange, setMoving }: {
  setMoving: (moving: boolean) => void;
  label: string; options: number[]; value: number; disabled: (value: number) => boolean; onChange: (value: number) => void;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const selectedIndex = options.indexOf(value);
  const current = useRef({ value, disabled, onChange, selectedIndex });
  current.current = { value, disabled, onChange, selectedIndex };

  useEffect(() => {
    clearTimeout(pending.current);
    setMoving(false);
    scroll.current?.scrollTo({ y: selectedIndex * wheelStep, animated: false });
    return () => clearTimeout(pending.current);
  }, [selectedIndex, setMoving]);

  function settle(offset: number) {
    const index = Math.max(0, Math.min(options.length - 1, Math.round(offset / wheelStep)));
    const next = options[index];
    const latest = current.current;
    setMoving(false);
    if (latest.disabled(next) || next === latest.value) {
      scroll.current?.scrollTo({ y: latest.selectedIndex * wheelStep, animated: false });
    } else {
      latest.onChange(next);
    }
  }

  return <View style={s.wheel}>
    <ScrollView ref={scroll} nestedScrollEnabled showsVerticalScrollIndicator={false}
      style={s.wheelScroll} snapToInterval={wheelStep} decelerationRate="fast" bounces={false}
      scrollEventThrottle={16} onContentSizeChange={() => scroll.current?.scrollTo({ y: current.current.selectedIndex * wheelStep, animated: false })}
      onScroll={({ nativeEvent }) => {
        const offset = nativeEvent.contentOffset.y;
        clearTimeout(pending.current);
        if (Math.abs(offset - current.current.selectedIndex * wheelStep) < 0.5) {
          setMoving(false);
          return;
        }
        setMoving(true);
        pending.current = setTimeout(() => settle(offset), 140);
      }}>
      {options.map(number => {
        const unavailable = disabled(number);
        const active = value === number && !unavailable;
        return <Pressable key={number} accessibilityRole="button" accessibilityLabel={label + ' ' + twoDigits(number)}
          aria-pressed={active} accessibilityState={{ selected: active, disabled: unavailable }}
          disabled={unavailable} focusable={active}
          onPress={() => { clearTimeout(pending.current); setMoving(false); onChange(number); }} style={s.wheelItem}>
          <Text style={[s.wheelNumber, unavailable && s.disabled]}>{twoDigits(number)}</Text>
          <Text style={s.zone}>{label}</Text>
        </Pressable>;
      })}
    </ScrollView>
    <View>
      {[-1,1].map(delta => {
        const number = value + delta;
        const unavailable = number < 0 || number >= options.length || disabled(number);
        return <Pressable key={delta} accessibilityRole="button"
          accessibilityLabel={(delta < 0 ? 'Giảm ' : 'Tăng ') + label.toLowerCase()}
          disabled={unavailable} onPress={() => onChange(number)} style={[s.arrow,unavailable && s.disabled]}>
          <Ionicons name={delta < 0 ? 'chevron-up' : 'chevron-down'} size={14} color={palette.muted}/>
        </Pressable>;
      })}
    </View>
  </View>;
}

const s = StyleSheet.create({
  trigger: { minHeight: 68, paddingHorizontal: 11, paddingVertical: 9, flexDirection: 'row', gap: 10, alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 15, borderColor: palette.line, borderWidth: 1 },
  value: { color: palette.ink, fontSize: 15, lineHeight: 20, fontWeight: '600' },
  calendarIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDF0D0', borderRadius: 12 },
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', backgroundColor: '#192E4873' },
  sheet: { width: '100%', maxWidth: 480, maxHeight: '96%', flexShrink: 1, borderTopLeftRadius: 27, borderTopRightRadius: 27, backgroundColor: '#fff', overflow: 'hidden' },
  handle: { height: 4, width: 40, borderRadius: 4, backgroundColor: palette.line, alignSelf: 'center', marginTop: 8, marginBottom: 4 },
  headerIcon: {padding:9,borderRadius:11,backgroundColor:palette.launch},
  title: {fontSize:18,fontWeight:'600',color:palette.ink},
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 5 },
  body: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: 20, gap: 9 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 5 },
  month: { color: palette.primary, fontSize: 16, fontWeight: '600' },
  monthButtons: { flexDirection: 'row', gap: 6 },
  iconButton: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: palette.line,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  close: { width: 38, height: 38, borderRadius: 19, borderWidth: 0, backgroundColor: palette.tint },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekCell: { width: '14.28%', height: 30, alignItems: 'center', justifyContent: 'center' },
  cell: { width: '14.28%', minHeight: 39, alignItems: 'center', justifyContent: 'center' },
  weekday: { fontSize: 12, color: palette.muted, fontWeight: '600' },
  sunday: { color: '#9A4B3A' },
  day: { width: 35, height: 35, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dayNumber: { color: palette.ink, fontSize: 15 },
  selected: { backgroundColor: palette.launch },
  selectedNumber: { color: palette.ink, fontWeight: '600' },
  disabled: { opacity: 0.32 },
  timeHeader: {flexDirection:'row',alignItems:'center',gap:7,borderTopWidth:1,borderColor:palette.line,paddingTop:14,marginTop:4},
  timeTitle: {fontSize:14,fontWeight:'600',color:palette.ink},
  zone: {fontSize:12,color:palette.muted},
  timeRow: {flexDirection:'row',alignItems:'center',gap:10},
  wheel: {height:wheelStep,flex:1,flexDirection:'row',borderRadius:12,backgroundColor:palette.tint,overflow:'hidden'},
  wheelScroll: {flex:1},
  wheelItem: {height:wheelStep,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10,paddingLeft:10},
  wheelNumber: {fontSize:24,fontWeight:'600',color:palette.ink,fontVariant:['tabular-nums']},
  arrow: {width:34,height:wheelStep/2,alignItems:'center',justifyContent:'center'},
  colon: {color:palette.ink,fontWeight:'600',fontSize:21},
  shortcuts: {flexDirection:'row',gap:7},
  shortcut: {flex:1,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:palette.line,borderRadius:10,minHeight:36},
  highlight: {borderColor:palette.launch,backgroundColor:palette.selected},
  shortcutText: {fontSize:13,color:palette.ink},
  confirm: {flexDirection:'row',gap:8,minHeight:46},
  footer: {paddingHorizontal:20,paddingTop:12,paddingBottom:16,gap:12},
  summary: {textAlign:'center',fontSize:13,fontWeight:'500',color:palette.ink},
});
