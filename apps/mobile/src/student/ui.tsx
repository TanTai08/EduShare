import { palette } from './palette';
import { useId, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../components/Typography';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Feather, Ionicons } from '@expo/vector-icons';
import { photoListingCategory, type Listing, type PublicUser } from '../../../../packages/contracts';
import { pointsCoverKind } from '../../../../packages/contracts/points-cover';
import { LabeledField, TextButton } from '../components/FormControls';
import { styles } from './styles';
import { PdfCover, type PdfCoverData } from './features/documents/PdfCover';

export function Button({ caption, onPress, alt = false, fill = false, disabled = false }: { caption: string; onPress: () => void; alt?: boolean; fill?: boolean; disabled?: boolean }) {
  return <TextButton label={caption} labelStyle={[styles.bold, !alt && styles.primaryText]} onPress={onPress} disabled={disabled}
    style={[styles.button, alt && styles.alt, fill && styles.flex, disabled && { opacity: 0.48 }]} />;
}
export function Field({ label, value, change, secret = false, error, multiline, maxLength, appearance, placeholder, keyboardType }: {
  label: string; value: string; change: (s: string) => void; secret?: boolean; error?: string;
  multiline?: boolean; maxLength?: number; appearance?: 'site'; placeholder?: string;
  keyboardType?: React.ComponentProps<typeof LabeledField>['keyboardType'];
}) {
  return <View>
    <LabeledField label={label} labelStyle={appearance === 'site' ? book.fieldLabel : styles.small} fieldStyle={appearance === 'site' ? book.field : styles.field}
      autoCapitalize="none" secureTextEntry={secret} value={value} onChangeText={change}
      multiline={multiline} maxLength={maxLength} keyboardType={keyboardType} placeholder={placeholder ?? label} accessibilityHint={error}
      style={[styles.input, appearance === 'site' && book.fieldInput, multiline && { minHeight: 80, textAlignVertical: 'top' }]} />
    {!!error && <Text accessibilityRole="alert" style={styles.notice}>{error}</Text>}
  </View>;
}
export function Avatar({ user, large = false }: { user: PublicUser; large?: boolean }) {
  return user.avatar ? <Image source={{ uri: user.avatar }} style={[styles.avatar, large && styles.largeAvatar]} /> : <View style={[styles.avatar, large && styles.largeAvatar]}><Text style={styles.bold}>{user.name.slice(0, 1)}</Text></View>;
}
const pointsIllustrations = {
  slides: require('../../../../packages/contracts/assets/points-covers/printed-slides.jpg'),
  photocopy: require('../../../../packages/contracts/assets/points-covers/photocopied-book.jpg'),
  textbook: require('../../../../packages/contracts/assets/points-covers/well-kept-book.jpg'),
};

type BookCoverData = PdfCoverData & Pick<Listing, 'type' | 'cover'> & Partial<Pick<Listing, 'category'>>;

function bookImageSource(doc: BookCoverData) {
  if (doc.cover?.trim()) return { uri: doc.cover };
  if (doc.type === 'points') return pointsIllustrations[pointsCoverKind(doc.category)];
}

export function Cover({ doc, wide = false, hero = false, desktop = false }: { doc: Listing; wide?: boolean; hero?: boolean; desktop?: boolean }) {
  const size = [styles.cover, wide && styles.wideCover, hero && styles.detailCover, desktop && styles.desktopCover];
  if (doc.type === 'digital' && (doc.hasPdfThumbnail || !doc.cover?.trim())) return <PdfCover doc={doc} frame={size} />;
  const source = bookImageSource(doc);
  return source ? <Image source={source} resizeMode={desktop ? 'contain' : 'cover'} style={size} /> : <View style={[size, { backgroundColor: desktop ? (doc.type === 'sale' ? palette.tint : '#E4F5F7') : (doc.type === 'sale' ? palette.primary : '#0D7490') }]}><Ionicons name="book-outline" color={desktop ? "#826009" : "#ffdc55"} size={desktop ? 48 : 24} /><Text style={[styles.coverTitle, desktop && styles.desktopCoverTitle]} numberOfLines={3}>{doc.title}</Text></View>;
}
export function Segments<T extends string>({ items, value, change }: {
  items: readonly { id: T; label: string; icon?: React.ComponentProps<typeof Ionicons>['name']; iconColor?: string }[]; value: T; change: (value: T) => void;
}) {
  return <View style={book.segments}>{items.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.label}
    accessibilityState={{ selected: item.id === value }} aria-pressed={item.id === value} onPress={() => change(item.id)} style={[book.segment, item.id === value && book.segmentActive]}>
    {item.icon && <Ionicons name={item.icon} size={16} color={item.iconColor || (item.id === value ? '#fff' : palette.primary)} />}
    <Text style={[book.segmentText, item.id === value && book.segmentTextActive]}>{item.label}</Text>
  </Pressable>)}</View>;
}

export function PanelGradient({ from, to }: { from: string; to: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return <View pointerEvents="none" aria-hidden style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" preserveAspectRatio="none">
      <Defs><LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="65%">
        <Stop offset="0%" stopColor={from} /><Stop offset="100%" stopColor={to} />
      </LinearGradient></Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  </View>;
}

const bookColors = {
  sale: { back: palette.primary, spine: palette.navy, accent: '#E59A24' },
};
export function BookCover({ doc, compact = false, fill = false, grid = false }: { doc: BookCoverData; grid?: boolean; fill?: boolean; compact?: boolean }) {
  const dimensions = grid ? book.gridImage : fill ? book.fill : compact ? book.compact : book.small;
  if (doc.type === 'digital' && (doc.hasPdfThumbnail || !doc.cover?.trim())) {
    return <PdfCover doc={doc} frame={[book.frame, dimensions]} compact={compact} />;
  }
  const source = bookImageSource(doc);
  if (source) return <Image source={source} resizeMode={grid && doc.category !== photoListingCategory ? "contain" : "cover"} style={[book.frame, dimensions]} />;
  const color = bookColors.sale;
  return (
    <View style={[book.frame, dimensions, { backgroundColor: color.back }]}>
      <View style={[book.spine, { backgroundColor: color.spine }]} />
      <View style={book.circle} />
      <View style={book.caption}><View style={[book.stripe, { backgroundColor: color.accent }]} />
        <Text style={book.code}>SÁCH IN</Text></View>
      <Text numberOfLines={compact ? 1 : 3} style={book.title}>{doc.title}</Text>
    </View>);
}
export type BookmarkProps = { saved: boolean; onSave: () => void; busy?: boolean };

export function BookArt({ doc, detail, saved, onSave, busy, onOpen }: BookmarkProps & { doc: Listing; detail?: boolean; onOpen?: () => void }) {
  const source = doc.type === 'digital' && doc.hasPdfThumbnail ? undefined : bookImageSource(doc);
  const [ratio, setRatio] = useState(0.76);
  const label = detail ? 'tài liệu' : doc.title;
  return <View style={[book.art, detail && book.detailArt]}>
    {Platform.OS === 'web' && source?.uri ?
      <img src={source.uri} alt={doc.title} style={{height: '82%', width: 'auto', maxWidth: '69%', objectFit: 'contain',
        borderRadius: 5, boxShadow: '0 6px 12px #0003'}} /> :
      <View style={[book.jacket, { aspectRatio: ratio }]}>
        {source ? <Image source={source} resizeMode="contain" style={[book.fill, {borderRadius: 5}]}
          onLoad={({nativeEvent}) => {
            const size = nativeEvent.source;
            if (size?.width && size.height) setRatio(size.width / size.height);
          }} /> : <BookCover doc={doc} fill />}
      </View>}
    {onOpen && <Pressable accessibilityRole="button" accessibilityLabel={doc.title} onPress={onOpen} style={StyleSheet.absoluteFill} />}
    <Pressable accessibilityRole="button" accessibilityLabel={(saved ? 'Bỏ lưu ' : 'Lưu ') + label}
      accessibilityState={{selected: saved}} disabled={busy} onPress={onSave} style={book.bookmark}>
      <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={detail ? 22 : 18} color={palette.ink} />
    </Pressable>
  </View>;
}

const navIcons = { home: 'home', people: 'users', person: 'user', add: 'plus' } as const;
export function Nav({ icon, label, press, active, create = false }: {
  icon: keyof typeof navIcons | 'sparkles'; label: string; press: () => void; active?: boolean; create?: boolean;
}) {
  const { width } = useWindowDimensions();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={create ? undefined : { selected: active }}
    onPress={press} style={styles.navItem}>
    <View style={create ? book.create : book.tabIcon}>
      {icon === 'sparkles' ? <Ionicons name={active ? 'sparkles' : 'sparkles-outline'} size={25} color={palette.ink} /> :
       active ? <Ionicons name={icon} size={26} color={palette.ink} /> :
        <Feather name={navIcons[icon]} size={create ? 27 : 24} color={palette.ink} />}
    </View>
    <Text numberOfLines={1} adjustsFontSizeToFit style={{color: palette.ink, fontSize: width < 365 ? 11 : width < 410 ? 12 : 13,
      fontWeight: active ? '700' : '500', lineHeight: 19}}>{label}</Text>
  </Pressable>;
}

const book = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: 9, justifyContent: 'space-between', padding: 8, paddingLeft: 11 },
  gridImage: { width: '100%', height: '100%', borderRadius: 0, padding: 0, paddingLeft: 0 },
  fill: { width: '100%', height: '100%' },
  compact: { width: 42, height: 52, padding: 5, paddingLeft: 8 },
  small: { width: 73, height: 91 },
  art: { backgroundColor: palette.search, borderRadius: 18, alignItems: 'center', justifyContent: 'center', aspectRatio: 1.16, marginBottom: 4 },
  detailArt: { aspectRatio: 1.55, maxHeight: 320, width: '100%' },
  jacket: { height: '82%', maxWidth: '69%', borderRadius: 5, boxShadow: '0 6px 12px #0003' },
  bookmark: { position: 'absolute', top: 0, right: 0, width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  spine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  circle: { position: 'absolute', width: 65, height: 65, borderRadius: 40, right: -24, bottom: -16, backgroundColor: '#ffffff24' },
  stripe: { width: 17, height: 3, borderRadius: 3 },
  caption: { gap: 4 },
  code: { color: '#fff', fontSize: 9, fontWeight: '800' },
  title: { color: '#fff', fontSize: 10, lineHeight: 13, fontWeight: '600' },
  tabIcon: { height: 46, justifyContent: 'center' },
  create: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.accent },
  segments: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: palette.line, borderRadius: 13 },
  segment: { flex: 1, minWidth: 0, minHeight: 37, paddingHorizontal: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 9 },
  segmentActive: { backgroundColor: palette.primary },
  segmentText: { color: palette.ink, fontSize: 12, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  field: { padding: 11, gap: 2, borderRadius: 13, backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: palette.muted },
  fieldInput: { fontSize: 14, fontWeight: '600', padding: 0 },
  segmentTextActive: { color: '#fff' },
});
