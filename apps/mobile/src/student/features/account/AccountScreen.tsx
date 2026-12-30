// Hiển thị và quản lý thông tin tài khoản cá nhân.
import { palette } from '../../palette';
import type { ComponentProps } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { PanelGradient } from '../../ui';
import { styles } from '../../styles';
import { EducationFields, type EducationDraft } from '../academic/EducationFields';
import type { User } from '../../models';
import type { Api } from '../../../services/api';
import { useFeature } from '../network/useFeature';

type Icon = ComponentProps<typeof Ionicons>['name'];

export function AccountScreen({ wide, api, me, onEdit, onEducation, onSaved, onMine, onDeals, onWallet, onLogout, onPublish,
  onInbox, onReputation }: {
  wide: boolean; api: Api; me: User; onEdit: () => void; onEducation: () => void; onSaved: () => void; onMine: () => void;
  onDeals: () => void; onWallet: () => void; onLogout: () => void; onPublish: () => void;
  onInbox: () => void; onReputation: () => void;
}) {
  const balance = useFeature<{ balance: number }>(api, '/points');
  const contacts = useFeature<{ id: string }[]>(api, '/chat');
  const reputation = useFeature<{ rating?: number; qrDeals: number }>(api, '/users/' + me.id);
  const points = balance.data?.balance ?? me.points;
  return <>
    <View style={account.header}>
      <Text accessibilityRole="header" style={[account.title, styles.flex, wide && {fontSize:26}]}>Cá nhân</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Đổi khu vực / trường" onPress={onEducation} style={account.edit}>
        <Ionicons name="create-outline" size={16} color={palette.primary} />
        <Text style={account.actionText}>Đổi trường / khu vực</Text>
      </Pressable>
    </View>
    <View style={[account.layout, wide && account.columns]}>
    <View style={[account.layout, wide && styles.flex]}>
    <View style={account.card}>
      <View style={account.row}>
        <ProfileAvatar user={me} />
        <View style={styles.flex}>
          <Text style={account.title}>{me.name}</Text>
          <Text style={account.school}>{[me.school, me.major, me.specialization].filter(Boolean).join(' · ')}</Text>
          <Text style={account.meta}>Khu vực hoạt động: {me.region}</Text>
        </View>
      </View>
      <View style={account.stats}>
        <Stat value={reputation.data ? reputation.data.qrDeals + ' lượt' : '—'} label="Giao nhận QR" backgroundColor={palette.cream} />
        <Stat value={reputation.data?.rating ? reputation.data.rating.toFixed(1) + ' ★' : '—'} label="Đánh giá uy tín" color="#99600E" />
        <Stat value={String(me.saved.length)} label="Đã lưu" backgroundColor={palette.selected} />
      </View>
    </View>
    {!!(balance.error || contacts.error || reputation.error) && <Pressable accessibilityRole="button" style={styles.panel}
      onPress={() => { balance.refresh(); contacts.refresh(); reputation.refresh(); }}>
      <Text style={styles.notice}>Chưa cập nhật đủ dữ liệu tài khoản. Nhấn để thử lại.</Text>
    </Pressable>}
    {!me.major && <AccountLink icon="school-outline" label="Bổ sung ngành học để cải thiện gợi ý" onPress={onEducation} />}
    <WalletCard balance={points} onPublish={onPublish} />
    </View>
    <View style={[account.layout, wide && styles.flex]}>
    <View style={account.links}>
      <AccountLink icon="mail-outline" label="Hộp thư giao dịch" onPress={onInbox}
        badge={contacts.data?.length ? contacts.data.length + ' hội thoại' : undefined} />
      <AccountLink icon="ribbon-outline" tint="#A46B13" label="Xem hồ sơ uy tín & đánh giá của tôi" onPress={onReputation} />
    </View>
    <View style={account.links}>
      <AccountLink icon="person-outline" label="Chỉnh sửa hồ sơ" onPress={onEdit} />
      <AccountLink icon="bookmark-outline" label="Tài liệu đã lưu" badge={me.saved.length + ' tài liệu'} onPress={onSaved} />
      <AccountLink icon="book-outline" label="Bài đăng của tôi" onPress={onMine} />
      <AccountLink icon="swap-horizontal-outline" label="Lịch sử giao dịch" onPress={onDeals} />
      <AccountLink icon="star-outline" label="Lịch sử EduPoints" onPress={onWallet} />
    </View>
    <View style={account.links}>
      <AccountLink icon="log-out-outline" tint="#AA3930" label="Đăng xuất" onPress={onLogout} />
    </View>
    </View>
    </View>
  </>;
}

export function EditProfileScreen({ me, avatar, name, setName, educationOnly, education, setEducation, onPickAvatar }: {
  me: User; avatar: string; name: string; setName: (name: string) => void; educationOnly: boolean;
  education: EducationDraft; setEducation: (value: EducationDraft) => void; onPickAvatar: () => void;
}) {
  const identity = <View style={account.nameField}>
    <View style={account.nameLabel}><Ionicons name="person-outline" size={16} color={palette.primaryHover} /><Text style={account.actionText}>Họ và tên</Text></View>
    <View style={account.nameBox}>
      <TextInput accessibilityLabel="Họ và tên" value={name} onChangeText={setName} maxLength={90} style={account.nameInput} />
      <Ionicons name="pencil-outline" size={16} color={palette.primaryHover} />
    </View>
  </View>;
  return <>
    {!educationOnly && <Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện" onPress={onPickAvatar} style={account.avatarEdit}>
      <View>
        <ProfileAvatar user={{ ...me, avatar }} large />
        <View style={account.camera}><Ionicons name="camera-outline" size={19} color={palette.onAccent} /></View>
      </View>
      <Text style={account.avatarTitle}>Đổi ảnh đại diện</Text>
    </Pressable>}
    <EducationFields value={education} change={setEducation} compact identity={educationOnly ? undefined : identity} />
  </>;
}

export function ProfileSaveButton({ busy, onSave }: { busy: boolean; onSave: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Lưu thay đổi" disabled={busy} onPress={onSave}
    style={[account.save, busy && account.saveDisabled]}>
    <Ionicons name="checkmark" color={palette.onAccent} size={19} /><Text style={account.saveLabel}>Lưu thay đổi</Text>
  </Pressable>;
}

export function WalletCard({ balance, onPublish }: {
  balance: number; onPublish: () => void;
}) {
  return <View style={account.wallet}>
    <PanelGradient from={palette.walletStart} to={palette.walletEnd} />
    <Text style={account.walletLabel}>Ví EduPoints khả dụng</Text>
    <View style={account.row}><Ionicons name="cash-outline" size={25} color="#E59A24" />
      <Text style={account.balance}>{balance} điểm</Text></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Đăng tài liệu" onPress={onPublish} style={account.walletAction}>
      <Ionicons name="add" size={17} color={palette.walletText} />
      <Text style={account.walletActionText}>Đăng tài liệu</Text>
    </Pressable>
  </View>;
}

function AccountLink({ icon, label, onPress, badge, tint = palette.primary }: {
  icon: Icon; label: string; onPress: () => void; badge?: string; tint?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={account.link}>
    <Ionicons name={icon} size={18} color={tint} />
    <Text style={[account.linkText, styles.flex]}>{label}</Text>
    {!!badge && <Text style={account.badge}>{badge}</Text>}
    <Ionicons name="chevron-forward" size={15} color={palette.muted} />
  </Pressable>;
}

export function ProfileAvatar({ user, large }: { user: User; large?: boolean }) {
  const initials = user.name.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toLocaleUpperCase('vi');
  return user.avatar ? <Image source={{ uri: user.avatar }} style={[account.avatar, large && account.largeAvatar]} /> :
    <View style={[account.avatar, large && account.largeAvatar]}><Text style={account.initials}>{initials}</Text></View>;
}

function Stat({ value, label, color = palette.ink, backgroundColor = palette.tint }: { value: string; label: string; color?: string; backgroundColor?: string }) {
  return <View style={[account.stat, { backgroundColor }]}>
    <Text style={[account.statValue, { color }]}>{value}</Text><Text style={account.statLabel}>{label}</Text>
  </View>;
}

const account = StyleSheet.create({
  layout: { gap: 12, minWidth: 0 },
  columns: { flexDirection:'row', gap:20, alignItems:'flex-start' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: palette.ink, fontSize: 18, fontWeight: '700' },
  edit: { flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 42, paddingHorizontal: 10,
    borderRadius: 20, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  actionText: { color: palette.ink, fontSize: 12, fontWeight: '700' },
  card: { padding: 14, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  school: { color: palette.primary, fontSize: 12, fontWeight: '600', marginVertical: 3 },
  meta: { color: palette.muted, fontSize: 12, lineHeight: 17 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: palette.selected, alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 17, fontWeight: '800', color: palette.goldInk },
  avatarEdit: { alignItems: 'center', gap: 8, alignSelf: 'center', paddingVertical: 4 },
  largeAvatar: { width: 106, height: 106, borderRadius: 53, borderWidth: 3, borderColor: palette.accent },
  avatarTitle: { color: palette.ink, fontSize: 14, fontWeight: '600' },
  camera: { position: 'absolute', bottom: 0, right: 0, width: 36, height: 36, borderWidth: 2, borderColor: '#fff', borderRadius: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: palette.accent },
  nameField: { gap: 6 },
  nameLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nameBox: { minHeight: 43, paddingHorizontal: 11, alignItems: 'center', flexDirection: 'row', gap: 8,
    borderRadius: 12, backgroundColor: palette.surface },
  nameInput: { flex: 1, minWidth: 0, paddingVertical: 8, color: palette.ink, fontSize: 14 },
  save: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, backgroundColor: palette.accent },
  saveDisabled: { opacity: 0.5 },
  saveLabel: { color: palette.onAccent, fontSize: 15, fontWeight: '600' },
  stats: { flexDirection: 'row', gap: 7, borderTopWidth: 1, borderColor: palette.tint, paddingTop: 9 },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', padding: 7, borderRadius: 13 },
  statValue: { fontWeight: '800', fontSize: 14 },
  statLabel: { color: palette.muted, fontSize: 11, textAlign: 'center' },
  wallet: { padding: 16, gap: 9, borderRadius: 18, overflow: 'hidden', backgroundColor: palette.navy },
  walletLabel: { color: palette.walletHint, fontSize: 13 },
  balance: { fontSize: 29, fontWeight: '800', color: palette.walletText },
  walletAction: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, padding: 6, borderRadius: 12, backgroundColor: '#ffffff26' },
  walletActionText: { color: palette.walletText, fontSize: 12, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  links: { borderWidth: 1, borderColor: palette.line, borderRadius: 18, overflow: 'hidden', backgroundColor: '#fff' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, minHeight: 49, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.line },
  linkText: { color: palette.ink, fontSize: 14, fontWeight: '700' },
  badge: { backgroundColor: palette.tint, color: palette.primary, borderRadius: 13, fontSize: 11, fontWeight: '700', paddingVertical: 4, paddingHorizontal: 8 },
});
