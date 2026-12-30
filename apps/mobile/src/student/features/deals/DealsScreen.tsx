// Quản lý yêu cầu đặt lịch, giao nhận và đánh giá giao dịch.
import { palette } from '../../palette';
import { useState } from 'react';
import { type Appointment, appointmentTimestamp, formatAppointment, parseAppointment } from '../../../../../../packages/contracts/appointment';
import { AppointmentPicker } from './AppointmentPicker';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import type { PublicUser } from '../../../../../../packages/contracts';
import { BookCover, Button, Field } from '../../ui';
import { styles } from '../../styles';
import { DocumentAction, DocumentActions } from '../documents/DocumentScreen';
import { money, status, type Deal } from '../../models';

export function DealsScreen({ desktop, dealFilter, setDealFilter, visibleDeals, onSelectDeal }: {
  desktop?: boolean; dealFilter: string; setDealFilter: (value: string) => void; visibleDeals: Deal[]; onSelectDeal: (id: string) => void;
}) {
  return <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={desktop && s.tabBar}
      contentContainerStyle={[s.historyFilters, desktop && {flexGrow:0}]}>
      {[
        { key: '', label: 'Tất cả' }, { key: 'requested', label: 'Chờ xác nhận' }, { key: 'scheduled', label: 'Đã hẹn' },
        { key: 'completed', label: 'Hoàn tất' }, { key: 'cancelled', label: 'Đã hủy' },
      ].map(item => {
        const selected = item.key === dealFilter;
        return <Pressable key={item.key} accessibilityRole="button" accessibilityState={{ selected }} aria-pressed={selected}
          onPress={() => setDealFilter(item.key)} style={[s.historyFilter, desktop && s.tab, selected && (desktop ? s.tabActive : s.historyFilterActive)]}>
          <Text style={[s.historyFilterLabel, desktop && {fontSize:13}, selected && (desktop ? s.tabLabel : s.historyFilterLabelActive)]}>{item.label}</Text>
        </Pressable>;
      })}
    </ScrollView>
    <View style={s.historyList}>
      {visibleDeals.length ? visibleDeals.map(deal => {
        const cancelled = deal.status === 'cancelled';
        const cost = deal.type === 'points' ? deal.price + ' EduPoints' : deal.type === 'sale' ? money(deal.price) :
          deal.type === 'gift' ? 'Miễn phí' : 'Đổi sách';
        const updated = deal.updatedAt && new Date(deal.updatedAt);
        const state = (
          <View style={desktop ? s.stateColumn : s.historyEnds}>
            <View style={[s.historyBadge, { backgroundColor: cancelled ? '#FDEDE9' : palette.selected }]}>
              <Text style={[s.historyStatus, { color: cancelled ? '#99372A' : palette.ink }]}>{status[deal.status] || deal.status}</Text>
            </View>
            {!!updated && <View style={s.historyFact}>
              <Ionicons name="time-outline" size={13} color={palette.muted} />
              <Text style={s.timestamp}>{updated.toLocaleTimeString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})} · {updated.toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</Text>
            </View>}
          </View>
        );
        return <Pressable accessibilityRole="button" key={deal._id} style={[s.historyCard, desktop && s.historyRow]} onPress={() => onSelectDeal(deal._id)}>
          {!desktop && state}
          <View style={[styles.row,desktop && styles.flex]}>
            <DealBook deal={deal} compact={desktop} />
            <View style={s.historyCopy}>
              <Text documentTitle style={s.historyTitle}>{deal.document?.title || 'Tài liệu'}</Text>
              {!!deal.counterparty && <Text style={s.historyCounterparty}>{deal.counterparty.name}</Text>}
              {!!deal.time && <HistoryFact icon="time-outline" text={deal.time} />}
              {!!deal.location && <HistoryFact icon="location-outline" text={deal.location} />}
            </View>
          </View>
          {desktop && state}
          <View style={desktop ? s.priceColumn : s.historyEnds}>
            <Text style={s.historyTitle}>{cost}</Text>
            <View style={s.historyFact}><Text style={s.historyCounterparty}>Chi tiết</Text>
              <Ionicons name="chevron-forward" size={14} color={palette.muted} /></View>
          </View>
        </Pressable>;
      }) : <View style={styles.emptyState}>
        <Ionicons name="swap-horizontal-outline" size={26} color={palette.primary} />
        <Text style={styles.bold}>{dealFilter ? 'Chưa có giao dịch ở trạng thái này' : 'Bạn chưa có giao dịch'}</Text>
        {!!dealFilter && <Button alt caption="Xem tất cả giao dịch" onPress={() => setDealFilter('')} />}
      </View>}
    </View>
  </>;
}

function HistoryFact({ icon, text }: { icon: 'time-outline' | 'location-outline'; text: string }) {
  return <View style={s.historyFact}>
    <Ionicons name={icon} size={13} color={palette.muted} />
    <Text style={s.historyDetail}>{text}</Text>
  </View>;
}

export function DealSummary({ deal, review = false, onProfile }: {
  deal: Deal; review?: boolean; onProfile?: (person: PublicUser) => void;
}) {
  return <View style={s.card}>
    <View style={styles.row}>
      <DealBook deal={deal} />
      <View style={styles.flex}>
        <Text documentTitle style={s.title}>{deal.document?.title || 'Tài liệu'}</Text>
        {!review && <>
          <Text style={[s.badge, deal.status === 'completed' && s.badgeDone, deal.status === 'cancelled' && s.badgeMuted]}>
            {status[deal.status] || deal.status}
          </Text>
          <Text style={s.payment}>{deal.type === 'sale' ? money(deal.price) + ' · Trả trực tiếp khi nhận' :
            deal.type === 'barter' ? 'Đổi sách nội vùng' : deal.type === 'gift' ? 'Nhận miễn phí' : deal.price + ' điểm · ' +
            (deal.status === 'cancelled' ? 'Đã hủy' : deal.status === 'completed' ? 'Đã sử dụng' : deal.status === 'requested' ? 'Giữ khi chốt lịch' : 'Đang giữ')}</Text>
        </>}
      </View>
    </View>
    <View style={s.facts}>
      {!review && !!deal.location && <Pressable accessibilityRole="link" onPress={() =>
        void Linking.openURL('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(deal.location!)).catch(() => Alert.alert('Không mở được bản đồ', deal.location))}>
        <Fact icon="location-outline" value={deal.location} />
        <Text style={styles.price}>Mở bản đồ ↗</Text>
      </Pressable>}
      {!review && !!deal.time && <Fact icon="calendar-outline" value={deal.time} />}
      {deal.counterparty && (onProfile ? <Pressable accessibilityRole="button" accessibilityLabel={'Xem hồ sơ ' + deal.counterparty.name}
        style={s.fact} onPress={() => onProfile(deal.counterparty!)}><Party deal={deal} />
        <Ionicons name="chevron-forward" size={15} color={palette.primary} /></Pressable> : <View style={s.fact}><Party deal={deal} /></View>)}
    </View>
  </View>;
}

export function timeNotice(deal: Deal) {
  const date = parseAppointment(deal.time || '');
  if (!date || !['scheduled', 'waiting'].includes(deal.status)) return '';
  const minutes = Math.ceil((appointmentTimestamp(date) - Date.now()) / 60000);
  if (minutes <= 0) return 'Đã đến giờ hẹn. Nếu chưa gặp nhau, hãy nhắn tin để đổi giờ hoặc hủy lịch.';
  return minutes <= 30 ? 'Còn ' + minutes + ' phút đến giờ giao nhận.' : '';
}

export function DealProgress({ deal, viewerId, busy, onProfile, onCancel, onHistory, onTime }: {
  onTime: (action: string, time: string) => void;
  deal: Deal; viewerId: string; busy: boolean; onProfile: (user: PublicUser) => void; onCancel: () => void; onHistory: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [proposal, setProposal] = useState<Appointment | null>(null);
  const complete = deal.status === 'completed';
  const cancelled = deal.status === 'cancelled';
  const current = deal.reviewed ? 4 : complete ? 3 : deal.status === 'requested' ? 1 : 2;
  const seller = viewerId === deal.seller;
  const stages = [
    { title: 'Thương lượng' },
    { title: 'Chốt lịch hẹn', detail: seller ? 'Chấp nhận lịch khi bạn sẵn sàng giao sách.' : 'Chờ người giao chấp nhận lịch.' },
    { title: 'Quét QR trao tay', detail: seller ? 'Tạo mã khi bạn gặp người nhận.' : 'Quét mã của người giao khi gặp mặt.' },
    { title: 'Đánh giá', detail: 'Chia sẻ trải nghiệm sau khi giao nhận.' },
  ];

  return <>
    {complete && <View style={s.success}>
      <View style={s.successIcon}><Ionicons name="checkmark" size={26} color="#fff" /></View>
      <Text accessibilityRole="header" style={s.title}>Giao nhận hoàn tất</Text>
      <Text style={styles.small}>{deal.qrVerifiedAt ? 'Đã xác nhận bằng mã QR' : 'Hai bên đã hoàn tất giao dịch'}</Text>
    </View>}
    <DealSummary deal={deal} onProfile={onProfile} />
    {!!timeNotice(deal) && <Text style={styles.bold}>{timeNotice(deal)}</Text>}
    {['scheduled', 'waiting'].includes(deal.status) && (deal.proposedTime ? <View style={s.card}>
      <Text style={styles.bold}>Đề xuất đổi giờ · {deal.proposedTime}</Text>
      <Text style={styles.small}>Lịch hiện tại vẫn có hiệu lực đến khi cả hai đồng ý.</Text>
      {deal.proposedBy !== viewerId && <Button caption="Đồng ý đổi giờ" disabled={busy} onPress={() => onTime('agree', deal.proposedTime!)} />}
      <Button alt caption={deal.proposedBy === viewerId ? 'Rút đề xuất' : 'Giữ giờ cũ'} disabled={busy}
        onPress={() => onTime('decline', deal.proposedTime!)} />
    </View> : <>
      <Pressable style={s.quiet} accessibilityRole="button" onPress={() => setEditing(!editing)}>
        <Text style={s.link}>{editing ? 'Đóng' : 'Đề xuất đổi giờ hẹn'}</Text>
      </Pressable>
      {editing && <View style={s.card}>
        <AppointmentPicker value={proposal} onChange={setProposal} />
        <Button caption="Gửi đề xuất" disabled={busy || !proposal} onPress={() => {
          if (proposal) onTime('propose', formatAppointment(proposal));
          setEditing(false);
        }} />
      </View>}
    </>)}
    {!!deal.cancellationReason && <Text style={styles.small}>{deal.cancellationReason}</Text>}
    {!cancelled && <View style={s.card}>
      {stages.map((stage, index) => <View key={stage.title} style={s.step}>
        <View style={s.rail}>
          <View style={[s.marker, index < current && s.markerDone, index === current && s.markerCurrent]}>
            {index < current && <Ionicons name="checkmark" size={13} color="#fff" />}
          </View>
          {index < stages.length - 1 && <View style={[s.line, index < current && s.lineDone]} />}
        </View>
        <View style={[s.stepBody, index === current && s.stepCurrent]}>
          <Text style={[s.stepTitle, index > current && s.stepInactive]}>{stage.title}</Text>
          {index === current && !!stage.detail && <Text style={styles.small}>{stage.detail}</Text>}
        </View>
      </View>)}
    </View>}
    {deal.reviewed && <Fact icon="checkmark-circle-outline" value="Bạn đã đánh giá giao dịch này." />}
    {['requested', 'scheduled', 'waiting'].includes(deal.status) && <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={s.quiet}>
      <Text style={s.cancel}>{deal.type === 'points' && deal.status !== 'requested' ? 'Hủy lịch và hoàn điểm' : 'Hủy lịch'}</Text>
    </Pressable>}
    {(complete || cancelled) && <Pressable accessibilityRole="button" onPress={onHistory} style={s.quiet}>
      <Text style={s.link}>Về lịch sử giao dịch</Text>
    </Pressable>}
  </>;
}

export function DealProgressActions({ deal, viewerId, busy, onChat, onQr, onReview, onAct }: {
  deal: Deal; viewerId: string; busy: boolean; onChat: (user: PublicUser) => void; onQr: () => void; onReview: () => void;
  onAct: (action: 'accept') => void;
}) {
  const seller = viewerId === deal.seller;
  const ongoing = ['requested', 'scheduled', 'waiting'].includes(deal.status);
  return (ongoing || (deal.status === 'completed' && !deal.reviewed)) ? <DocumentActions>
    {ongoing && deal.counterparty && <DocumentAction label="Nhắn tin 1-1" icon="chatbubble-outline" outline onPress={() => onChat(deal.counterparty!)} />}
    {deal.status === 'requested' && seller && <DocumentAction label="Chấp nhận lịch" icon="calendar-outline" wide disabled={busy} onPress={() => onAct('accept')} />}
    {['scheduled', 'waiting'].includes(deal.status) && <DocumentAction label={seller ? 'Mã QR giao nhận' : 'Quét mã QR'} icon="qr-code-outline"
      wide disabled={busy} onPress={onQr} />}
    {deal.status === 'completed' && !deal.reviewed &&
      <DocumentAction label="Đánh giá giao dịch" icon="star-outline" wide disabled={busy} onPress={onReview} />}
  </DocumentActions> : null;
}

const ratingLabels = ['', 'Rất không hài lòng', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'];

export function ReviewScreen({ deal, rating, setRating, message, setMessage }: {
  deal: Deal; rating: number; setRating: (rating: number) => void; message: string; setMessage: (text: string) => void;
}) {
  const suggestions = ['Sách đúng mô tả', 'Đúng giờ', 'Trao đổi rõ ràng'];
  return <>
    <DealSummary deal={deal} review />
    <View style={s.card}>
      <Text accessibilityRole="header" style={s.reviewTitle}>Trải nghiệm của bạn thế nào?</Text>
      <View style={s.stars}>{[1, 2, 3, 4, 5].map(value => <Pressable key={value} accessibilityRole="button" accessibilityLabel={value + ' sao'}
        accessibilityState={{ selected: rating === value }} aria-pressed={rating === value} style={s.star} onPress={() => setRating(value)}>
        <Ionicons name={value <= rating ? 'star' : 'star-outline'} size={32} color={value <= rating ? '#C37711' : palette.muted} />
      </Pressable>)}</View>
      <Text accessibilityLiveRegion="polite" style={s.ratingLabel}>{ratingLabels[rating] || 'Chọn từ 1 đến 5 sao'}</Text>
      <View style={s.suggestions}>{suggestions.map(item => {
        const lines = message.split('\n');
        const selected = lines.includes(item);
        return <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected }} aria-pressed={selected}
          style={[s.suggestion, selected && s.selectedSuggestion]} onPress={() => {
            if (selected) setMessage(lines.filter(line => line !== item).join('\n'));
            else if (message.trimEnd().length + item.length + 1 <= 500) setMessage([message.trimEnd(), item].filter(Boolean).join('\n'));
          }}>
          {selected && <Ionicons name="checkmark" size={13} color={palette.primary} />}<Text style={s.suggestionText}>{item}</Text>
        </Pressable>;
      })}</View>
      <Field appearance="site" label="Nhận xét" placeholder="Chia sẻ trải nghiệm của bạn…" value={message} change={setMessage} multiline maxLength={500} />
    </View>
  </>;
}

function DealBook({ deal, compact }: { deal: Deal; compact?: boolean }) {
  return <BookCover compact={compact} doc={{ title: deal.document?.title || 'Tài liệu',
    cover: deal.document?.cover, type: deal.type === 'points' || deal.type === 'barter' ? 'points' : 'sale' }} />;
}

function Fact({ icon, value }: { icon: React.ComponentProps<typeof Ionicons>['name']; value: string }) {
  return <View style={s.fact}><Ionicons name={icon} size={17} color={palette.primary} /><Text style={[styles.small, styles.flex]}>{value}</Text></View>;
}

function Party({ deal }: { deal: Deal }) {
  return <><Ionicons name="person-outline" size={17} color={palette.primary} />
    <View style={styles.flex}><Text style={styles.bold}>{deal.counterparty?.name}</Text>
      {!!deal.counterparty?.school && <Text style={styles.small}>{deal.counterparty.school}</Text>}</View></>;
}

const s = StyleSheet.create({
  card: { gap: 11, padding: 13, borderRadius: 16, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  tabBar: {flexGrow:0,flexShrink:0,borderBottomWidth:1,borderColor:palette.line},
  tab: {flexGrow:0,borderWidth:0,borderBottomWidth:3,borderRadius:0,borderColor:'transparent',paddingHorizontal:15},
  tabActive: {borderBottomColor:palette.launch},
  tabLabel: {color:palette.ink,fontWeight:'600'},
  historyRow: {flexDirection:'row',alignItems:'center',gap:20,paddingHorizontal:18},
  stateColumn: {width:'28%',gap:7},
  priceColumn: {minWidth:114,alignItems:'flex-end',gap:7},
  historyEnds: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  timestamp: { color: palette.muted, fontSize: 12 },
  historyTitle: { color: palette.ink, fontSize: 14, fontWeight: '600' },
  historyCard: { gap: 10, padding: 14, borderRadius: 15, borderWidth: 1, borderColor: palette.line, backgroundColor: '#fff' },
  title: { fontSize: 18, lineHeight: 23, fontWeight: '700', color: palette.ink },
  badge: { alignSelf: 'flex-start', marginTop: 5, marginBottom: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10,
    color: '#7A480B', backgroundColor: '#FEF2D5', fontSize: 11, fontWeight: '800' },
  badgeDone: { color: palette.primaryHover, backgroundColor: palette.tint },
  badgeMuted: { color: palette.muted, backgroundColor: palette.tint },
  historyFilters: { flexDirection: 'row', flexGrow: 1, gap: 6 },
  historyFilter: { minHeight: 42, flexGrow:1, alignItems:'center', paddingHorizontal: 8, paddingVertical: 5, justifyContent: 'center', borderRadius: 9,
    backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line },
  historyFilterActive: { backgroundColor: palette.primaryHover, borderColor: palette.primaryHover },
  historyFilterLabel: { color: palette.muted, fontSize: 12, fontWeight: '500' },
  historyFilterLabelActive: { color: '#fff' },
  historyList: { gap: 9 },
  historyCopy: { flex: 1, minWidth: 0, gap: 4 },
  historyBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  historyStatus: { flexShrink: 1, fontSize: 11, lineHeight: 15, fontWeight: '500' },
  historyCounterparty: { color: palette.secondary, fontSize: 13, fontWeight: '400' },
  historyFact: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  historyDetail: { flex: 1, color: palette.muted, fontSize: 11 },
  payment: { color: palette.muted, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  facts: { borderTopWidth: 1, borderColor: palette.tint, paddingTop: 9, gap: 9 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  success: { alignItems: 'center', padding: 17, borderRadius: 16, gap: 6, borderWidth: 1, borderColor: palette.railHover, backgroundColor: palette.selected },
  successIcon: { width: 43, height: 43, borderRadius: 24, backgroundColor: palette.primary, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', alignItems: 'stretch', gap: 7 },
  rail: { width: 24, alignItems: 'center', paddingTop: 6 },
  marker: { width: 19, height: 19, borderRadius: 11, borderWidth: 2, borderColor: palette.primary, alignItems: 'center', justifyContent: 'center' },
  markerDone: { backgroundColor: palette.primary, borderColor: palette.primary },
  markerCurrent: { borderColor: palette.primary, borderWidth: 3 },
  line: { flex: 1, width: 2, minHeight: 7, marginTop: 3, backgroundColor: palette.line },
  lineDone: { backgroundColor: palette.primary },
  stepBody: { flex: 1, minHeight: 32, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 9, gap: 3 },
  stepCurrent: { backgroundColor: palette.tint },
  stepTitle: { color: palette.ink, fontSize: 14, fontWeight: '700' },
  stepInactive: { color: palette.muted, fontWeight: '600' },
  quiet: { alignSelf: 'center', paddingHorizontal: 8, paddingVertical: 5 },
  cancel: { color: '#853E30', fontSize: 13, fontWeight: '600' },
  link: { color: palette.primaryHover, fontSize: 13, fontWeight: '800' },
  reviewTitle: { color: palette.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  star: { minWidth: 43, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  ratingLabel: { textAlign: 'center', color: '#7A480B', fontSize: 13, fontWeight: '700' },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginVertical: 3 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 13, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 8, paddingVertical: 5 },
  selectedSuggestion: { borderColor: palette.primary, backgroundColor: palette.tint },
  suggestionText: { color: palette.ink, fontSize: 12 },
});
