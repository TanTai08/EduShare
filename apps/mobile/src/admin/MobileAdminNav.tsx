// Hiển thị thanh điều hướng quản trị trên màn hình điện thoại.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Typography';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { desktopNav, type ViewName } from './navigation';
import { layout } from './layout';
import { colors, Icon, s, type IconName } from './ui';

const primary = desktopNav.filter(({ key }) => ['overview', 'screen', 'posts', 'users'].includes(key));
const secondary = desktopNav.filter(item => !primary.includes(item));

function Badge({ count }: { count: number }) {
  return count > 0 ? <Text style={styles.badge}>{count > 99 ? '99+' : count}</Text> : null;
}

export function MobileAdminNav({ tab, go, pending, reports, logout, logoutBusy }: {
  tab: ViewName; go: (key: ViewName) => void; pending: number; reports: number;
  logout: () => void; logoutBusy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const close = () => setOpen(false);
  function button(key: ViewName | 'more', title: string, icon: IconName, count = 0) {
    const active = key === 'more' ? open || !primary.some(item => item.key === tab) : !open && tab === key;
    return <Pressable key={key} accessibilityRole="button" accessibilityLabel={title}
      accessibilityHint={count ? key === 'more' ? count + ' báo cáo cần xử lý' : count + ' bài chờ duyệt' : undefined}
      accessibilityState={{ selected: active }} style={[layout.bottomItem, active && {backgroundColor: colors.railActive, borderRadius: 10}]}
      onPress={() => key === 'more' ? setOpen(true) : go(key)}>
      <View>
        <Icon name={icon} size={21} color={active ? colors.onAccent : colors.railIcon} />
        <View style={styles.counter}><Badge count={count} /></View>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[layout.bottomLabel, active && layout.bottomActive]}>{title}</Text>
    </Pressable>;
  }
  function row(key: ViewName | 'logout', title: string, icon: IconName) {
    const exiting = key === 'logout';
    return <Pressable key={key} accessibilityRole="button" accessibilityLabel={title} disabled={exiting && logoutBusy}
      onPress={() => { close(); if (key === 'logout') logout(); else go(key); }}
      style={({ pressed }) => [s.row, styles.row, (pressed || tab === key) && styles.active]}>
      <Icon name={icon} color={exiting ? colors.red : colors.primary} />
      <Text style={[s.bold, s.flex, exiting && {color: colors.red}]}>{title}</Text>
      {key === 'reports' && <Badge count={reports} />}
      {!exiting && <Icon name="chevron-forward" color={colors.muted} />}
    </Pressable>;
  }
  return <View style={layout.bottom}>
    {primary.map(item => button(item.key, item.title, item.icon, item.key === 'screen' ? pending : 0))}
    {button('more', 'Thêm', 'ellipsis-horizontal', reports)}
    <Modal transparent visible={open} animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
        <View style={[styles.sheet, {paddingBottom: insets.bottom + 12}]}>
          <View style={s.between}>
            <Text style={s.h2}>Quản trị EduShare</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng menu" onPress={close} style={{padding: 12}}>
              <Icon name="close" />
            </Pressable>
          </View>
          <ScrollView>
            {secondary.map(item => row(item.key, item.title, item.icon))}
            {row('settings', 'Cài đặt hệ thống', 'settings-outline')}
            {row('logout', 'Đăng xuất', 'log-out-outline')}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  active: { backgroundColor: colors.selected },
  counter: { position: 'absolute', top: -5, left: 15, width: 30, alignItems: 'flex-start' },
  badge: { backgroundColor: colors.red, color: colors.white, fontSize: 10, fontWeight: '800',
    minWidth: 17, lineHeight: 17, textAlign: 'center', borderRadius: 10, paddingHorizontal: 4, overflow: 'hidden' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#1C1C1C88' },
  sheet: { maxHeight: '90%', backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16 },
  row: { minHeight: 50, paddingHorizontal: 12, borderRadius: 12 },
});
