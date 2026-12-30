// Xem hồ sơ công khai và đánh giá của người đăng.
import { palette } from '../../palette';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import { listingLabels, type Listing, type PublicUser } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import { price } from '../../models';
import { useFeature } from '../network/useFeature';

type ProfileReview = {
  _id: string;
  rating: number;
  text: string;
  book?: string;
  createdAt?: string;
  verified?: boolean;
  author?: Pick<PublicUser, 'name' | 'school'>;
};

type Reputation = PublicUser & {
  major?: string;
  joinedAt?: string;
  rating?: number;
  reviewCount?: number;
  qrDeals: number;
  pdfs: number;
  replyRate?: number;
  replyMinutes?: number;
  books: Listing[];
  moreBooks?: boolean;
  reviews: ProfileReview[];
};

const forest = palette.ink;
const emerald = palette.primary;
const muted = palette.muted;
const amber = '#E59A24';
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const reviewDateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

function dateLabel(value: string | undefined, formatter: Intl.DateTimeFormat) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? formatter.format(date) : '';
}

export function PublicProfileScreen({ person, api, onOpen }: {
  person: PublicUser;
  api: Api;
  onOpen: (listing: Listing) => void;
}) {
  const sample = person.id.startsWith('sample');
  const { data, loading, error, refresh } = useFeature<Reputation>(api, sample ? '' : '/users/' + person.id);
  const profile = data || person;
  const nameParts = profile.name.replace(/\s+\([^()]+\)\s*$/, '').match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];
  const initials = nameParts.slice(-2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('vi') || 'E';
  const joined = dateLabel(data?.joinedAt, monthFormat);
  const reviews = data?.reviews ?? [];
  const books = data?.books ?? [];
  const allVerified = reviews.length > 0 && reviews.every(review => review.verified);
  const stats = [
    { label: 'Đánh giá', value: data?.rating?.toFixed(1).replace('.', ',') ?? '—', star: true, color: '#8A4905', surface: '#FFF6DF' },
    { label: 'Đơn QR xong', value: data?.qrDeals ?? '—', color: emerald, surface: palette.tint },
    { label: 'Phản hồi', value: data?.replyRate === undefined ? '—' : data.replyRate + '%', color: forest, surface: palette.tint },
    { label: 'PDF chia sẻ', value: data?.pdfs ?? '—', color: palette.ink, surface: palette.tint },
  ];

  return <>
    <View style={s.card}>
      <View style={s.identity}>
        {profile.avatar ? <Image source={{ uri: profile.avatar }} style={s.avatar} /> :
          <View style={s.avatar}><Text style={s.initials}>{initials}</Text></View>}
        <View style={s.fill}>
          <Text accessibilityRole="header" style={s.name}>{profile.name}</Text>
          <Text style={s.school}>{[profile.school, data?.major].filter(Boolean).join(' · ')}</Text>
          {(profile.region || joined) && <Text style={s.meta}>
            {[profile.region && 'Khu vực ' + profile.region, joined && 'Tham gia từ ' + joined].filter(Boolean).join(' · ')}
          </Text>}
        </View>
      </View>
      <View style={s.stats}>
        {stats.map(stat => <View key={stat.label} style={[s.stat, { backgroundColor: stat.surface }]}>
          <View style={s.statValue}>
            <Text style={[s.value, { color: stat.color }]}>{stat.value}</Text>
            {stat.star && stat.value !== '—' && <Ionicons name="star" size={11} color={stat.color} />}
          </View>
          <Text style={[s.statLabel, { color: stat.color }]}>{stat.label}</Text>
        </View>)}
      </View>
      {data?.replyMinutes !== undefined && <View style={s.inline}>
        <Ionicons name="time-outline" size={14} color={emerald} />
        <Text style={s.meta}>Thời gian phản hồi gần đây {data.replyMinutes === 0 ? 'dưới 1 phút' : 'khoảng ' + data.replyMinutes + ' phút'}</Text>
      </View>}
    </View>

    {loading && <View style={[s.card, s.inline]}><ActivityIndicator color={emerald} /><Text style={s.meta}>Đang tải hồ sơ uy tín…</Text></View>}
    {error && <View style={s.card}>
      <Text style={s.meta}>{error}</Text>
      <Pressable accessibilityRole="button" onPress={refresh} style={s.retry}>
        <Text style={s.school}>Thử lại</Text>
      </Pressable>
    </View>}
    {sample && <View style={s.card}><Text style={s.meta}>Hồ sơ mẫu</Text></View>}

    {data && <>
      <View style={s.card}>
        <View style={s.sectionHeader}>
          <Text accessibilityRole="header" style={[s.sectionTitle, s.fill]}>Nhận xét từ sinh viên ({data.reviewCount ?? reviews.length})</Text>
          {allVerified && <Verified />}
        </View>
        {!reviews.length && <Text style={s.meta}>Chưa có nhận xét từ giao dịch.</Text>}
        {reviews.map(review => <View key={review._id} style={s.rowCard}>
          <View style={s.sectionHeader}>
            <Text style={[s.rowTitle, s.fill]}>{review.author?.name || 'Sinh viên EduShare'}</Text>
            <View accessible accessibilityLabel={review.rating + ' trên 5 sao'} style={s.stars}>
              {Array.from({ length: 5 }, (_, index) => <Ionicons key={index}
                name={index < review.rating ? 'star' : 'star-outline'} size={13} color={index < review.rating ? amber : palette.primary} />)}
            </View>
          </View>
          {!!review.book && <Text style={s.school}>Đã giao dịch: {review.book}</Text>}
          {!!review.text && <Text style={s.review}>{review.text}</Text>}
          <View style={s.sectionHeader}>
            <Text style={[s.meta, s.fill]}>
              {[review.author?.school, dateLabel(review.createdAt, reviewDateFormat)].filter(Boolean).join(' · ')}
            </Text>
            {!allVerified && review.verified && <Verified />}
          </View>
        </View>)}
        {data.reviewCount !== undefined && data.reviewCount > reviews.length && <Text style={s.meta}>Hiển thị {reviews.length} nhận xét mới nhất.</Text>}
      </View>

      <View style={s.card}>
        <Text accessibilityRole="header" style={s.sectionTitle}>Tài liệu đang đăng ({books.length}{data.moreBooks ? '+' : ''})</Text>
        {!books.length && <Text style={s.meta}>Chưa có tài liệu đang đăng.</Text>}
        {books.map(book => <Pressable key={book.id} accessibilityRole="button" accessibilityLabel={'Xem tài liệu ' + book.title}
          onPress={() => onOpen(book)} style={({ pressed }) => [s.rowCard, s.listing, pressed && s.pressed]}>
          <View style={s.fill}>
            <Text documentTitle style={s.rowTitle} numberOfLines={2}>{book.title}</Text>
            <Text style={s.meta}>{[listingLabels[book.type], book.type === 'digital' ? 'Toàn quốc' : profile.region].filter(Boolean).join(' · ')}</Text>
          </View>
          <Text style={[s.price, book.type === 'points' && s.points]}>{price(book)}</Text>
          <Ionicons name="chevron-forward" size={14} color={emerald} />
        </Pressable>)}
      </View>
    </>}
  </>;
}

function Verified() {
  return <View style={s.inline}>
    <Ionicons name="shield-checkmark-outline" size={13} color={emerald} />
    <Text style={s.verified}>Đã quét QR</Text>
  </View>;
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderColor: palette.line, borderWidth: 1, borderRadius: 17, padding: 13, gap: 10,
    boxShadow: '0px 1px 2px #10241b0b' },
  identity: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  fill: { flex: 1, minWidth: 0 },
  avatar: { width: 49, height: 49, borderRadius: 25, backgroundColor: forest, alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#fff', fontSize: 17, fontWeight: '700' },
  name: { color: forest, fontWeight: '700', fontSize: 17, marginBottom: 2 },
  school: { color: palette.primaryHover, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  meta: { color: muted, fontSize: 12, lineHeight: 17 },
  stats: { flexDirection: 'row', gap: 5, borderTopColor: palette.tint, borderTopWidth: 1, paddingTop: 10 },
  stat: { flex: 1, minWidth: 0, paddingHorizontal: 2, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 11, gap: 3 },
  statValue: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  value: { fontSize: 15, fontWeight: '700' },
  statLabel: { fontSize: 10, fontWeight: '600', textAlign: 'center' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { color: forest, fontWeight: '700', fontSize: 14 },
  verified: { color: palette.primaryHover, fontSize: 10, fontWeight: '700' },
  rowCard: { padding: 10, gap: 3, borderWidth: 1, borderColor: palette.line, borderRadius: 12, backgroundColor: palette.search },
  rowTitle: { color: forest, fontWeight: '700', fontSize: 13 },
  review: { color: palette.primaryHover, fontSize: 13, lineHeight: 19 },
  stars: { flexDirection: 'row', gap: 2 },
  listing: { flexDirection: 'row', gap: 7, alignItems: 'center', minHeight: 48 },
  pressed: { backgroundColor: palette.tint },
  price: { color: emerald, fontSize: 12, fontWeight: '700' },
  points: { color: '#8A4905' },
  retry: { alignSelf: 'flex-start', padding: 8, borderRadius: 8, backgroundColor: palette.tint },
});
