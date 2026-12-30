// Hiển thị biểu mẫu đăng mới hoặc chỉnh sửa tài liệu.
import { palette } from '../../palette';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View, type TextInputProps } from 'react-native';
import { Text, TextInput } from '../../../components/Typography';
import { Ionicons } from '@expo/vector-icons';
import {
  bookListingCategory, exchangePointRange, listingCategory, listingLabels, listingTextFields, listingTextKeys,
  pdfDailyRewardLimit, pdfRewardBands, pdfUploadMaxMb, pointsShareReward, printedListingCategories, publishedListingTypes,
  standardHandoffReward, type PublishedListingType,
} from '../../../../../../packages/contracts';
import { Button } from '../../ui';
import { styles } from '../../styles';
import { money, type blank } from '../../models';
import type { PublishErrors } from './validation';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const modeIcons: Record<PublishedListingType, Icon> = {
  digital: 'document-text-outline', points: 'layers-outline', sale: 'cash-outline',
};

export function PublishScreen({ onPreview, wide, editing, busy, page, region, school, form, aiFields, errors, type, formField, chooseType, onCover, onCamera, onReadCover, onPickFile,
  scanBusy, scanning, scanError, scanFeedback, changingLegacyMode, onBack, onSubmit, onEdit, onMine }: {
  onPreview: () => void; wide: boolean; editing: boolean; busy: boolean;
  page: 'publish' | 'preview' | 'posted'; region: string; school?: string; form: typeof blank; aiFields: string[]; errors: PublishErrors; type: PublishedListingType;
  formField: (key: keyof typeof blank) => (value: string) => void; chooseType: (type: PublishedListingType) => void;
  onCover: () => void; onCamera?: () => void; onReadCover: () => void; onPickFile: () => void;
  scanBusy: boolean; scanning: boolean; scanError: boolean; scanFeedback: string; changingLegacyMode: boolean;
  onBack: () => void; onSubmit: () => void; onEdit: () => void; onMine: () => void;
}) {
  const [showHelp, setShowHelp] = useState(false);
  const [showRewards, setShowRewards] = useState(false);
  const digital = type === 'digital';
  const category = listingCategory(type, form.category);
  const pointsRange = exchangePointRange(category);
  const modes = changingLegacyMode ? publishedListingTypes.filter(item => item !== 'digital') : publishedListingTypes;
  if (page === 'publish') return <>
    <View style={publish.heading}>
      <View style={publish.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={publish.iconControl}>
          <Ionicons name="arrow-back" color={palette.ink} size={17} />
        </Pressable>
        <Text accessibilityRole="header" aria-level={1} style={[publish.title, styles.flex, {fontSize:wide ? 26 : 21}]}>{editing ? 'Sửa tài liệu' : 'Đăng tài liệu mới'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Hướng dẫn đăng tài liệu" accessibilityState={{ expanded: showHelp }}
          onPress={() => setShowHelp(value => !value)} style={publish.iconControl}>
          <Ionicons name="help-circle-outline" color={palette.ink} size={18} />
        </Pressable>
      </View>
      <Text style={publish.subtitle}>{editing ? 'Kiểm tra nội dung trước khi gửi duyệt lại.' : 'Tự lưu bản nháp trên thiết bị, trừ tệp và ảnh.'}</Text>
    </View>
    {showHelp && <View style={publish.card}>
      <Text style={publish.hint}>{digital ? `Chọn tài liệu PDF, DOC hoặc DOCX có dung lượng tối đa ${pdfUploadMaxMb} MB. Chỉ chia sẻ tài liệu bạn có quyền đăng.` :
        'Dùng ảnh bìa rõ chữ để AI gợi ý thông tin. Kiểm tra lại các trường trước khi gửi duyệt.'}</Text>
    </View>}
    <View style={wide ? styles.webSplit : styles.detailStack}>
    <View style={[styles.detailStack, wide && styles.flex]}>
    <View style={publish.card}>
      <Text accessibilityRole="header" style={publish.cardTitle}>Hình thức chia sẻ</Text>
      <View style={publish.modes}>
        {modes.map(item => {
          const selected = item === type;
          return <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected, disabled: scanBusy }}
            aria-pressed={selected} accessibilityLabel={listingLabels[item]} disabled={scanBusy} onPress={() => chooseType(item)}
            style={[publish.mode, selected && publish.modeSelected]}>
            <Ionicons name={modeIcons[item]} size={22} color={selected ? palette.onAccent : palette.ink} />
            <Text style={[publish.modeLabel, selected && publish.modeLabelSelected]}>{item === 'points' ? 'Đổi điểm' : listingLabels[item]}</Text>
          </Pressable>;
        })}
      </View>
      {!digital && <>
        <View style={publish.row}>
          {printedListingCategories.map(item => {
            const selected = item === category;
            const icon = item === bookListingCategory ? 'book-outline' : 'copy-outline';
            return <Pressable key={item} accessibilityRole="button" accessibilityLabel={item} aria-pressed={selected}
              accessibilityState={{ selected, disabled: scanBusy }} disabled={scanBusy} onPress={() => formField('category')(item)}
              style={[publish.paperMode, selected && publish.paperSelected]}>
              <Ionicons name={icon} size={15} color={palette.primaryHover} />
              <Text style={publish.paperLabel}>{item}</Text>
              {selected && <Ionicons name="checkmark" size={13} color={palette.primaryHover} />}
            </Pressable>;
          })}
        </View>
      </>}
    </View>
    {digital ? <>
      <Pressable accessibilityRole="button" accessibilityLabel="Chọn tệp tài liệu" onPress={onPickFile} style={publish.coverBox}>
        <UploadHeading digital />
        <Text numberOfLines={2} style={publish.coverText}>{form.fileName || `PDF, DOC, DOCX · Tối đa ${pdfUploadMaxMb} MB`}</Text>
        <View style={[publish.coverAction, publish.coverActionBright, {flex: 0}]}>
          <Ionicons name="folder-open-outline" color="#fff" size={17} />
          <Text style={publish.coverActionInk}>{form.fileName ? 'Đổi tệp' : 'Chọn tệp'}</Text>
        </View>
      </Pressable>
      {!!errors.fileUrl && <Text accessibilityRole="alert" style={styles.notice}>{errors.fileUrl}</Text>}
      <Pressable accessibilityRole="button" accessibilityState={{expanded: showRewards}} style={[publish.row, publish.reward]}
        onPress={() => setShowRewards(value => !value)}>
        <Ionicons name="layers-outline" size={16} color={palette.ink} />
        <Text style={publish.rewardText}>Thưởng đến {Math.max(...pdfRewardBands.map(b => b.points))} EduPoints cho mỗi PDF được duyệt.</Text>
        <Ionicons name={showRewards ? 'chevron-down' : 'chevron-forward'} size={13} color={palette.ink} />
      </Pressable>
      {showRewards && <Text style={publish.hint}>Chỉ thưởng cho PDF tải lên trực tiếp · {pdfRewardBands.map(band => band.label + ' +' + band.points).join(' · ')} EduPoints. Tối đa {pdfDailyRewardLimit} tệp được thưởng mỗi ngày. Tệp Word được chuyển sang PDF để đọc và tải xuống.</Text>}
    </> : <View style={publish.coverBox}>
      <UploadHeading digital={false} />
      <Text style={publish.coverText}>Chụp rõ tên sách để AI gợi ý thông tin. Bạn có thể sửa trước khi đăng.</Text>
      {!!form.cover && <Image accessibilityLabel="Ảnh tài liệu đã chọn" source={{ uri: form.cover }} resizeMode="contain" style={publish.coverPhoto} />}
      {(scanning || !!scanFeedback) && <View style={publish.row}>
        {scanning && <ActivityIndicator size="small" color={palette.onAccent} />}
        <Text accessibilityRole={scanError ? 'alert' : undefined} accessibilityLiveRegion="polite" style={publish.coverText}>
          {scanning ? 'AI đang đọc ảnh…' : scanFeedback}
        </Text>
      </View>}
      <View style={publish.row}>
        <CoverAction label={form.cover ? 'Đổi ảnh' : 'Chọn ảnh'} icon="image-outline" disabled={scanBusy} onPress={onCover} />
        {onCamera && <CoverAction label="Chụp ảnh" icon="camera-outline" standout disabled={scanBusy} onPress={onCamera} />}
      </View>
      {form.cover.startsWith('data:') && <CoverAction label="Quét lại" icon="scan-outline" disabled={scanBusy} onPress={onReadCover} />}
      {!!errors.cover && <Text accessibilityRole="alert" style={styles.notice}>{errors.cover}</Text>}
    </View>}
    </View>
    <View style={[styles.detailStack, wide && styles.flex]}>
    <View style={publish.card}>
      <Text accessibilityRole="header" style={publish.cardTitle}>Thông tin tài liệu</Text>
      {listingTextKeys.map(key => {
        const { label, max } = listingTextFields[key];
        const placeholder = key === 'title' ? (digital ? 'Ví dụ: Đề cương ôn tập Mạng máy tính' : 'Ví dụ: Giáo trình Mạng máy tính') :
          key === 'subject' ? 'Nhập môn học (ví dụ: Mạng máy tính)' : 'Mô tả chi tiết về tài liệu…';
        return <PublishField key={key} optional={key === 'description'} label={aiFields.includes(key) ? label + ' · AI' : label} value={form[key]} onChangeText={formField(key)}
          placeholder={placeholder} error={errors[key]} maxLength={max} multiline={key === 'description'} />;
      })}
      {!digital && <PublishField label="Tình trạng tài liệu" placeholder="Ví dụ: Mới 95%, không viết vẽ…"
        value={form.condition} onChangeText={formField('condition')} error={errors.condition} maxLength={180} />}
      {!digital && <PublishField label={type === 'sale' ? 'Giá bán (VNĐ)' : 'Số điểm quy đổi'}
        placeholder={type === 'sale' ? 'Nhập giá bán' : pointsRange.min + '–' + pointsRange.max + ' điểm'}
        unit={type === 'sale' ? 'VNĐ' : 'Điểm'} keyboardType="numeric" value={form.cost} onChangeText={formField('cost')} error={errors.cost} />}
      {type === 'points' && <Text style={publish.hint}>Sau khi quét QR, bạn nhận số điểm quy đổi và có thể nhận thêm {pointsShareReward} điểm cho 3 lượt thưởng đầu tiên, sau đó {standardHandoffReward} điểm mỗi lượt.</Text>}
    </View>
    <View style={publish.range}>
      <Ionicons name={digital ? 'globe-outline' : 'location-outline'} color={palette.primaryHover} size={17} />
      <Text style={[publish.hint,styles.flex]}>{digital ? 'Tài liệu số miễn phí · Toàn quốc' : 'Giao nhận nội vùng · ' + [region, school].filter(Boolean).join(' · ')}</Text>
    </View>
    {wide && <PublishPreviewButton disabled={busy || scanBusy} onPress={onPreview} />}
    </View>
    </View>
  </>;
  if (page === 'preview') return <>
    <View style={publish.card}>
      {!digital && !!form.cover && <Image source={{ uri: form.cover }} style={styles.picture} resizeMode="contain" />}
      <Text style={publish.hint}>{form.subject} · {digital ? 'Tài liệu số' : category}</Text>
      <Text documentTitle style={styles.heading}>{form.title}</Text>
      <Text style={styles.price}>{type === 'sale' ? money(Number(form.cost)) + ' · Trả trực tiếp' : type === 'points' ? form.cost + ' điểm' : 'Miễn phí'}</Text>
      {!!form.description.trim() && <Text style={styles.body}>{form.description}</Text>}
      {!digital && <Text style={styles.body}>Tình trạng · {form.condition}</Text>}
      <View style={publish.range}>
        <Ionicons name={digital ? 'document-text-outline' : 'location-outline'} color={palette.primaryHover} size={18} />
        <Text style={[publish.hint, styles.flex]}>{digital ? form.fileName || 'Tệp đã tải lên' : 'Giao nhận tại ' + region}</Text>
      </View>
    </View>
    <Button caption="Gửi bài để duyệt" disabled={busy} onPress={onSubmit} />
    <Button caption="Chỉnh sửa" alt disabled={busy} onPress={onEdit} />
  </>;
  return <View style={styles.hero}><Ionicons name="checkmark-circle" size={50} color={palette.primary} /><Text style={styles.heading}>Tài liệu đang chờ duyệt</Text><Button caption="Bài đăng của tôi" onPress={onMine} /></View>;
}

export function PublishPreviewButton({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Xem trước bài đăng" disabled={disabled} onPress={onPress}
    style={[publish.previewButton, disabled && publish.disabled]}>
    <Text style={publish.previewLabel}>Xem trước bài đăng</Text>
    <Ionicons name="arrow-forward" color={palette.onAccent} size={18} />
  </Pressable>;
}

function UploadHeading({digital}: {digital: boolean}) {
  return <View style={publish.row}>
    <View style={publish.coverCopy}>
      <View style={publish.row}>
        <Ionicons name={digital ? 'cloud-upload-outline' : 'sparkles-outline'} size={14} color={palette.onAccent} />
        <Text style={publish.eyebrow}>{digital ? 'TÀI LIỆU SỐ' : 'TỰ ĐIỀN BẰNG AI'}</Text>
      </View>
      <Text accessibilityRole="header" style={publish.coverTitle}>{digital ? 'Tải tệp tài liệu' : 'Nhận diện ảnh bìa'}</Text>
    </View>
    <View style={publish.art}>
      <View style={publish.sheetBack} />
      <View style={publish.sheet}><Ionicons name={digital ? 'cloud-upload-outline' : 'scan-outline'} size={26} color="#1C1C1C" /></View>
    </View>
  </View>;
}

function CoverAction({ label, icon, disabled, onPress, standout }: {
  label: string; icon: Icon; disabled: boolean; onPress: () => void; standout?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[publish.coverAction, standout && publish.coverActionBright, disabled && publish.disabled]}>
    <Ionicons name={icon} color={standout ? '#fff' : palette.ink} size={15} />
    <Text style={[publish.coverActionText, standout && publish.coverActionInk]}>{label}</Text>
  </Pressable>;
}

function PublishField({ label, optional, error, unit, multiline, ...input }: Pick<TextInputProps,
  'placeholder' | 'value' | 'onChangeText' | 'keyboardType' | 'maxLength' | 'multiline'> & { label: string; optional?: boolean; error?: string; unit?: string }) {
  return <View style={publish.field}>
    <Text style={publish.fieldLabel}>{label}{!optional && <Text style={publish.required}> *</Text>}</Text>
    <View style={[publish.inputBox, !!error && publish.inputError]}>
      <TextInput {...input} accessibilityLabel={label} accessibilityHint={error} autoCapitalize="none" multiline={multiline}
        placeholderTextColor={palette.muted} style={[publish.input, multiline && publish.multiline]} />
      {!!unit && <Text style={publish.unit}>{unit}</Text>}
    </View>
    {!!error && <Text accessibilityRole="alert" style={publish.error}>{error}</Text>}
  </View>;
}

const publish = StyleSheet.create({
  heading: { gap: 4, paddingBottom: 2 },
  navigation: { gap: 8, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  iconControl: { width: 38, height: 38,
    alignItems: 'center', justifyContent: 'center' },
  title: { color: palette.ink, fontSize: 28, lineHeight: 34, fontWeight: '700' },
  subtitle: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  card: { gap: 13 },
  cardTitle: { color: palette.ink, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  modes: { flexDirection: 'row', gap: 8 },
  mode: { backgroundColor: palette.surface, flex: 1, minWidth: 0, minHeight: 72, paddingHorizontal: 4, paddingVertical: 5, gap: 4,
    justifyContent: 'center', alignItems: 'center', borderRadius: 16, borderWidth: 1, borderColor: palette.line },
  modeSelected: { backgroundColor: palette.accent, borderColor: palette.accent },
  modeLabel: { flexShrink: 1, color: palette.primaryHover, textAlign: 'center', fontSize: 11, fontWeight: '500', lineHeight: 14 },
  modeLabelSelected: { color: palette.onAccent, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  paperMode: { backgroundColor: palette.surface, flex: 1, minWidth: 0, minHeight: 36, paddingHorizontal: 5, paddingVertical: 5, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 9, borderWidth: 1, borderColor: palette.line },
  paperSelected: { backgroundColor: palette.selected, borderColor: palette.accent },
  paperLabel: { flexShrink: 1, textAlign: 'center', color: palette.ink, fontSize: 11, fontWeight: '500' },
  hint: { flexShrink: 1, color: palette.muted, fontSize: 12, lineHeight: 17 },
  reward: { minHeight: 42, backgroundColor: palette.cream, padding: 10, borderRadius: 12 },
  rewardText: { flex: 1, fontSize: 11, color: palette.ink },
  coverBox: { gap: 12, backgroundColor: palette.accent, borderRadius: 19, padding: 15 },
  coverCopy: { flex: 1, gap: 7 },
  eyebrow: { color: palette.onAccent, fontSize: 10, fontWeight: '600', letterSpacing: 0.6 },
  coverTitle: { color: palette.onAccent, fontSize: 17, lineHeight: 23, fontWeight: '700' },
  coverText: { flexShrink: 1, color: palette.onAccent, fontSize: 12, lineHeight: 17 },
  art: { width: 50, height: 48, alignItems: 'center', justifyContent: 'center' },
  sheetBack: { position: 'absolute', width: 39, height: 46, right: 0, borderRadius: 6, backgroundColor: '#0002', transform: [{rotate:'13deg'}] },
  sheet: { width: 40, height: 46, borderRadius: 6, backgroundColor: '#FFFAE9', transform: [{rotate:'-9deg'}], alignItems:'center', justifyContent:'center' },
  coverPhoto: { width: '100%', height: 144, borderRadius: 11, backgroundColor: palette.line },
  coverAction: { flex: 1, minWidth: 0, minHeight: 41, borderRadius: 22, backgroundColor: '#fff',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  coverActionBright: { backgroundColor: '#1C1C1C' },
  coverActionText: { color: palette.ink, fontSize: 12, fontWeight: '500' },
  coverActionInk: { color: '#fff', fontSize: 12, fontWeight: '600' },
  disabled: { opacity: 0.48 },
  field: { gap: 4 },
  fieldLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: palette.ink },
  required: { color: '#AA412F' },
  inputBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: palette.surface, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  input: { flex: 1, minWidth: 0, minHeight: 43, paddingHorizontal: 10, paddingVertical: 7, fontSize: 14, color: palette.ink },
  multiline: { minHeight: 66, textAlignVertical: 'top' },
  unit: { marginRight: 8, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: palette.line, fontSize: 10, fontWeight: '800', color: palette.primaryHover },
  inputError: { borderColor: '#BF5B4D' },
  error: { color: '#9E3629', fontSize: 12, lineHeight: 16 },
  range: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 3 },
  previewButton: { flexDirection: 'row', gap: 10, minHeight: 45, borderRadius: 12, backgroundColor: palette.reader, paddingHorizontal: 30, justifyContent: 'center', alignItems: 'center' },
  previewLabel: { color: palette.onAccent, textAlign: 'center', fontSize: 14, fontWeight: '600' },
});
