import type { ComponentProps } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PanelGradient } from '../../ui';
import { styles } from '../../styles';
import { EducationFields, type EducationDraft } from '../academic/EducationFields';
import type { User } from '../../models';
import type { Api } from '../../../services/api';
import { useFeature } from '../network/useFeature';

type Icon = ComponentProps<typeof Ionicons>['name'];

export function AccountScreen({ api, me, onEdit, onEducation, onSaved, onMine, onDeals, onWallet, onLogout, onPrint, onPublish,
  onInbox, onReputation }: {
  api: Api; me: User; onEdit: () => void; onEducation: () => void; onSaved: () => void; onMine: () => void;
  onDeals: () => void; onWallet: () => void; onLogout: () => void; onPrint: () => void; onPublish: () => void;
  onInbox: () => void; onReputation: () => void;
}) {
  const balance = useFeature<{ balance: number }>(api, '/points');
  const contacts = useFeature<{ id: string }[]>(api, '/chat');
  const reputation = useFeature<{ rating?: number; qrDeals: number }>(api, '/users/' + me.id);
  const points = balance.data?.balance ?? me.points;
  return <>
    <View style={account.header}>
      <Text accessibilityRole="header" style={[account.title, styles.flex]}>Cá nhân &amp; Ví điểm</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Đổi khu vực / trường" onPress={onEducation} style={account.edit}>
        <Ionicons name="create-outline" size={16} color="#1B7F5A" />
        <Text style={account.actionText}>Đổi khu vực / trường</Text>
      </Pressable>
    </View>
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
        <Stat value={reputation.data ? reputation.data.qrDeals + ' lượt' : '—'} label="Giao nhận QR" />
        <Stat value={reputation.data?.rating ? reputation.data.rating.toFixed(1) + ' ★' : '—'} label="Đánh giá uy tín" color="#99600E" />
        <Stat value={points + ' pts'} label="EduPoints" color="#1B7F5A" />
      </View>
    </View>
    <WalletCard balance={points} region={me.region} onPrint={onPrint} onPublish={onPublish} />
    <View style={account.links}>
      <AccountLink icon="mail-outline" label="Hộp thư giao dịch riêng 1-1" onPress={onInbox}
        badge={contacts.data?.length ? contacts.data.length + ' hội thoại' : undefined} />
      <AccountLink icon="ribbon-outline" tint="#A46B13" label="Xem hồ sơ uy tín & đánh giá của tôi" onPress={onReputation} />
    </View>
    <View style={account.links}>
      <AccountLink icon="person-outline" label="Chỉnh sửa hồ sơ" onPress={onEdit} />
      <AccountLink icon="bookmark-outline" label="Tài liệu đã lưu" onPress={onSaved} />
      <AccountLink icon="book-outline" label="Bài đăng của tôi" onPress={onMine} />
      <AccountLink icon="swap-horizontal-outline" label="Lịch sử giao dịch" onPress={onDeals} />
      <AccountLink icon="star-outline" label="Lịch sử EduPoints" onPress={onWallet} />
      <AccountLink icon="log-out-outline" label="Đăng xuất" onPress={onLogout} />
    </View>
  </>;
}

export function EditProfileScreen({ me, avatar, name, setName, educationOnly, education, setEducation, onPickAvatar }: {
  me: User; avatar: string; name: string; setName: (name: string) => void; educationOnly: boolean;
  education: EducationDraft; setEducation: (value: EducationDraft) => void; onPickAvatar: () => void;
}) {
  const identity = <View style={account.nameField}>
    <View style={account.nameLabel}><Ionicons name="person-outline" size={16} color="#105E48" /><Text style={account.actionText}>Họ và tên</Text></View>
    <View style={account.nameBox}>
      <TextInput accessibilityLabel="Họ và tên" value={name} onChangeText={setName} maxLength={90} style={account.nameInput} />
      <Ionicons name="pencil-outline" size={16} color="#105E48" />
    </View>
  </View>;
  return <>
    {!educationOnly && <Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện" onPress={onPickAvatar} style={account.avatarEdit}>
      <ProfileAvatar user={{ ...me, avatar }} />
      <View style={styles.flex}>
        <Text style={account.avatarEyebrow}>Hồ sơ của bạn</Text>
        <Text style={account.avatarTitle}>Ảnh đại diện</Text>
      </View>
      <View style={account.camera}><Ionicons name="camera-outline" size={17} color="#E1F4DB" /></View>
    </Pressable>}
    <EducationFields value={education} change={setEducation} compact identity={educationOnly ? undefined : identity} />
  </>;
}

export function ProfileSaveButton({ busy, onSave }: { busy: boolean; onSave: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Lưu thay đổi" disabled={busy} onPress={onSave}
    style={[account.save, busy && account.saveDisabled]}>
    <Ionicons name="checkmark" color="#D7F2E3" size={19} /><Text style={account.saveLabel}>Lưu thay đổi</Text>
  </Pressable>;
}

export function WalletCard({ balance, region, onPrint, onPublish }: {
  balance: number; region: string; onPrint: () => void; onPublish: () => void;
}) {
  return <View style={account.wallet}>
    <PanelGradient from="#0F3D2E" to="#1B7F5A" />
    <View style={[account.row, account.walletTop]}>
      <Text style={account.walletLabel}>Ví EduPoints khả dụng</Text>
      <Text style={account.rate}>1 điểm = 1.000đ in ấn</Text>
    </View>
    <View style={account.row}><Ionicons name="cash-outline" size={25} color="#E59A24" />
      <Text style={account.balance}>{balance} điểm</Text></View>
    <View style={account.row}>
      <WalletAction icon="gift-outline" label={region ? 'In PDF tại ' + region : 'In PDF nội vùng'} onPress={onPrint} amber />
      <WalletAction icon="add" label="Đăng tài liệu" onPress={onPublish} />
    </View>
  </View>;
}

function WalletAction({ icon, label, onPress, amber }: { icon: Icon; label: string; onPress: () => void; amber?: boolean }) {
  const color = amber ? '#10241B' : '#fff';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[account.walletAction, amber && account.amber]}>
    <Ionicons name={icon} size={17} color={color} />
    <Text style={[account.walletActionText, { color }]}>{label}</Text>
  </Pressable>;
}

function AccountLink({ icon, label, onPress, badge, tint = '#1B7F5A' }: {
  icon: Icon; label: string; onPress: () => void; badge?: string; tint?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={account.link}>
    <Ionicons name={icon} size={18} color={tint} />
    <Text style={[account.linkText, styles.flex]}>{label}</Text>
    {!!badge && <Text style={account.badge}>{badge}</Text>}
    <Ionicons name="chevron-forward" size={15} color="#597367" />
  </Pressable>;
}

function ProfileAvatar({ user }: { user: User }) {
  const initials = user.name.trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toLocaleUpperCase('vi');
  return user.avatar ? <Image source={{ uri: user.avatar }} style={account.avatar} /> :
    <View style={account.avatar}><Text style={account.initials}>{initials}</Text></View>;
}

function Stat({ value, label, color = '#0F3D2E' }: { value: string; label: string; color?: string }) {
  return <View style={account.stat}>
    <Text style={[account.statValue, { color }]}>{value}</Text><Text style={account.statLabel}>{label}</Text>
  </View>;
}

const account = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: '#10241B', fontSize: 18, fontWeight: '700' },
  edit: { flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 36, paddingHorizontal: 9,
    borderRadius: 20, borderWidth: 1, borderColor: '#D4E4DC', backgroundColor: '#fff' },
  actionText: { color: '#0F3D2E', fontSize: 12, fontWeight: '700' },
  card: { padding: 14, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: '#E2ECE7', backgroundColor: '#fff' },
  school: { color: '#1B7F5A', fontSize: 12, fontWeight: '600', marginVertical: 3 },
  meta: { color: '#526B5F', fontSize: 12, lineHeight: 17 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#1B7F5A', alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 17, fontWeight: '800', color: '#fff' },
  avatarEdit: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 14, borderRadius: 18, backgroundColor: '#123C32' },
  avatarEyebrow: { color: '#D8EEAA', fontSize: 10, fontWeight: '800', textTransform: 'uppercase' },
  avatarTitle: { color: '#fff', fontSize: 17, fontWeight: '800', marginTop: 2 },
  camera: { width: 38, height: 38, borderRadius: 11, justifyContent: 'center', alignItems: 'center', backgroundColor: '#2A574B' },
  nameField: { gap: 6 },
  nameLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nameBox: { minHeight: 43, paddingHorizontal: 11, alignItems: 'center', flexDirection: 'row', gap: 8,
    borderWidth: 1, borderColor: '#DCE9E2', borderRadius: 12, backgroundColor: '#F1F6F3' },
  nameInput: { flex: 1, minWidth: 0, paddingVertical: 8, color: '#132B24', fontSize: 14 },
  save: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, backgroundColor: '#105E48' },
  saveDisabled: { opacity: 0.5 },
  saveLabel: { color: '#fff', fontSize: 14, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: 7, borderTopWidth: 1, borderColor: '#EEF4F0', paddingTop: 9 },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', padding: 7, borderRadius: 13, backgroundColor: '#F4F8F5' },
  statValue: { fontWeight: '800', fontSize: 14 },
  statLabel: { color: '#526B5F', fontSize: 11, textAlign: 'center' },
  wallet: { padding: 16, gap: 9, borderRadius: 18, overflow: 'hidden', backgroundColor: '#0F3D2E' },
  walletTop: { flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 5 },
  walletLabel: { color: '#E9F4EE', fontSize: 13 },
  rate: { color: '#FDE68A', fontSize: 11, fontWeight: '700', backgroundColor: '#ffffff25',
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 14 },
  balance: { fontSize: 29, fontWeight: '800', color: '#fff' },
  walletAction: { flex: 1, minWidth: 0, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, padding: 6, borderRadius: 12, backgroundColor: '#ffffff26' },
  walletActionText: { fontSize: 12, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  amber: { backgroundColor: '#E59A24' },
  links: { borderWidth: 1, borderColor: '#E2ECE7', borderRadius: 18, overflow: 'hidden', backgroundColor: '#fff' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, minHeight: 49, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#E2ECE7' },
  linkText: { color: '#10241B', fontSize: 14, fontWeight: '700' },
  badge: { backgroundColor: '#E6F4EE', color: '#1B7F5A', borderRadius: 13, fontSize: 11, fontWeight: '700', paddingVertical: 4, paddingHorizontal: 8 },
});
