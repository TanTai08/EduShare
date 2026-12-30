// Chọn khoảng thời gian xem dữ liệu quản trị.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Typography';
import { Action, Icon, colors, s } from './ui';
import { layout } from './layout';
import { type Period, periods, timeLabel, displayDate, vnToday, monthDays, offsetDay } from './dateSelection';

type Props = { value: Period; change: (v: Period) => void; allowAll?: boolean };

export function RangeCalendar({ value, change }: Props) {
  const today = vnToday();
  const end = value.to || today;
  const [from, start] = useState(value.from || offsetDay(end, 1 - Number(value.period || 1)));
  const [to, finish] = useState(end);
  const [month, view] = useState(end.slice(0, 7));
  const [editing, edit] = useState<'from' | 'to'>('from');
  function select(day: string) {
    if (editing === 'from' || day < from) {
      start(day);
      finish('');
      edit('to');
    } else {
      finish(day);
      edit('from');
    }
  }
  function move(delta: number) {
    const d = new Date(month + '-01T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + delta);
    view(d.toISOString().slice(0, 7));
  }
  const next = month >= today.slice(0, 7);
  return (
    <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
      <View style={s.between}>
        {(['from', 'to'] as const).map((key) => {
          const date = key === 'from' ? from : to;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: editing === key }}
              onPress={() => {
                edit(key);
                if (date) view(date.slice(0, 7));
              }}
              style={{
                borderBottomWidth: 2,
                borderColor: editing === key ? colors.primary : colors.line,
                paddingBottom: 6,
                flex: 1,
                alignItems: key === 'from' ? 'flex-start' : 'flex-end',
              }}
            >
              <Text style={s.muted}>{key === 'from' ? 'Từ ngày' : 'Đến ngày'}</Text>
              <Text style={s.h2}>{date ? displayDate(date) : 'Chọn ngày'}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.between}>
        <View
          style={[s.row, { backgroundColor: colors.tint, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 }]}
        >
          <Icon name="calendar-outline" size={16} />
          <Text style={s.bold}>{month.slice(5) + '/' + month.slice(0, 4)}</Text>
        </View>
        <View style={s.row}>
          {[-1, 1].map((n) => (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={n < 0 ? 'Tháng trước' : 'Tháng sau'}
              disabled={n > 0 && next}
              onPress={() => move(n)}
              style={[styles.center, { width: 44, height: 44, opacity: n > 0 && next ? 0.25 : 1 }]}
            >
              <Icon name={n < 0 ? 'chevron-back' : 'chevron-forward'} />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {['Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'CN'].map((d) => (
          <Text key={d} style={[s.bold, { flex: 1, textAlign: 'center', fontSize: 12 }]}>
            {d}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {monthDays(month).map((day, i) => {
          const edge = day === from || day === to;
          const active = day >= from && day <= (to || from);
          return day ? (
            <Pressable
              key={day}
              accessibilityRole="button"
              accessibilityLabel={displayDate(day)}
              accessibilityState={{ selected: active, disabled: day > today }}
              disabled={day > today}
              onPress={() => select(day)}
              style={[styles.cell, styles.center]}
            >
              <View
                style={[
                  styles.center,
                  {
                    width: '100%',
                    height: 36,
                    backgroundColor: active ? colors.selected : 'transparent',
                    borderTopLeftRadius: day === from ? 20 : 0,
                    borderBottomLeftRadius: day === from ? 20 : 0,
                    borderTopRightRadius: day === (to || from) ? 20 : 0,
                    borderBottomRightRadius: day === (to || from) ? 20 : 0,
                  },
                ]}
              >
                <View
                  style={[
                    styles.center,
                    { width: 34, height: 34, borderRadius: 17, backgroundColor: edge ? colors.accent : 'transparent' },
                  ]}
                >
                  <Text
                    style={[
                      s.body,
                      {
                        color: colors.ink,
                        opacity: day > today ? 0.3 : 1,
                        fontWeight: edge || day === today ? '800' : '400',
                      },
                    ]}
                  >
                    {day.slice(8)}
                  </Text>
                </View>
              </View>
            </Pressable>
          ) : (
            <View key={i} style={styles.cell} />
          );
        })}
      </View>
      <View style={s.row}>
        {[1, 7, 30].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            onPress={() => {
              start(offsetDay(today, 1 - n));
              finish(today);
              view(today.slice(0, 7));
              edit('from');
            }}
            style={[
              styles.center,
              styles.preset,
              to === today && from === offsetDay(today, 1 - n) && { backgroundColor: colors.selected },
            ]}
          >
            <Text style={s.bold}>{n === 1 ? 'Hôm nay' : n + ' ngày'}</Text>
          </Pressable>
        ))}
      </View>
      <Action label="Chọn ngày" kind="strong" disabled={!to} onPress={() => change({ period: '', from, to })} />
    </ScrollView>
  );
}

export function PeriodSelect({ value, change, allowAll = true }: Props) {
  const [mode, open] = useState<'list' | 'custom'>();
  const close = () => open(undefined);
  const apply = (v: Period) => {
    change(v);
    close();
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Thời gian, ' + timeLabel(value)}
        style={[s.row, styles.select]}
        onPress={() => open('list')}
      >
        <Icon name="calendar-outline" size={17} />
        <Text style={s.body}>{timeLabel(value)}</Text>
        <Icon name="chevron-down" size={14} />
      </Pressable>
      <Modal transparent visible={!!mode} onRequestClose={close} animationType="fade">
        <View style={layout.overlay}>
          <View style={[layout.dialog, { maxWidth: 440 }]}>
            <View style={s.between}>
              <Text style={s.h2}>{mode === 'custom' ? 'Tùy chọn ngày' : 'Thời gian'}</Text>
              <Action label="Đóng" kind="text" onPress={close} />
            </View>
            {mode === 'custom' ? (
              <RangeCalendar value={value} change={apply} />
            ) : (
              <ScrollView style={{ flexShrink: 1 }}>
                {periods
                  .filter((p) => allowAll || p.id)
                  .map((p) => {
                    const current = (value.from ? 'custom' : value.period || '') === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        accessibilityRole="button"
                        accessibilityLabel={p.name}
                        accessibilityState={{ selected: current }}
                        style={[
                          s.between,
                          { minHeight: 48, borderRadius: 10, paddingHorizontal: 12 },
                          current && { backgroundColor: colors.selected },
                        ]}
                        onPress={() => (p.id === 'custom' ? open('custom') : apply({ period: p.id }))}
                      >
                        <Text style={s.body}>{p.name}</Text>
                        {current && <Icon name="checkmark" />}
                      </Pressable>
                    );
                  })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  select: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 44,
    alignSelf: 'flex-start',
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  cell: { width: '14.2857%', height: 42 },
  preset: { flex: 1, minHeight: 42, borderRadius: 20, borderColor: colors.line, borderWidth: 1 },
});
