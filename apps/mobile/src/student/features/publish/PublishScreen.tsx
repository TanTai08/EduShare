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
import { Button, PanelGradient } from '../../ui';
import { styles } from '../../styles';
import { money, type blank } from '../../models';
import type { PublishErrors } from './validation';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const modeIcons: Record<PublishedListingType, Icon> = {
  digital: 'document-text-outline', points: 'swap-horizontal-outline', sale: 'pricetag-outline',
};

export function PublishScreen({ wide, editing, busy, page, region, school, form, aiFields, errors, type, formField, chooseType, onCover, onCamera, onReadCover, onPickFile,
  scanBusy, scanning, scanError, scanFeedback, changingLegacyMode, onBack, onSubmit, onEdit, onMine }: {
  wide: boolean; editing: boolean; busy: boolean;
  page: 'publish' | 'preview' | 'posted'; region: string; school?: string; form: typeof blank; aiFields: string[]; errors: PublishErrors; type: PublishedListingType;
  formField: (key: keyof typeof blank) => (value: string) => void; chooseType: (type: PublishedListingType) => void;
  onCover: () => void; onCamera?: () => void; onReadCover: () => void; onPickFile: () => void;
  scanBusy: boolean; scanning: boolean; scanError: boolean; scanFeedback: string; changingLegacyMode: boolean;
  onBack: () => void; onSubmit: () => void; onEdit: () => void; onMine: () => void;
}) {
  const [showHelp, setShowHelp] = useState(false);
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
            <Ionicons name={modeIcons[item]} size={17} color={selected ? '#fff' : palette.muted} />
            <Text style={[publish.modeLabel, selected && publish.modeLabelSelected]}>{item === 'points' ? 'Đổi điểm' : listingLabels[item]}</Text>
          </Pressable>;
        })}
      </View>
      {!digital && <>
        <Text style={publish.hint}>Loại tài liệu giấy</Text>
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
      <Pressable accessibilityRole="button" accessibilityLabel="Chọn tệp tài liệu" onPress={onPickFile} style={publish.pdfBox}>
        <PanelGradient from={palette.uploadStart} to={palette.uploadEnd} />
        <View style={publish.row}>
          <Ionicons name="cloud-upload-outline" color="#FDE68A" size={20} />
          <Text style={publish.pdfTitle}>Tải tệp tài liệu</Text>
          <Text style={publish.pill}>{form.fileName ? 'Đổi tệp' : 'Chọn tệp'}</Text>
        </View>
        <View style={[publish.row, publish.file]}>
          <Ionicons name="document-text-outline" color="#BAE6FD" size={16} />
          <Text numberOfLines={1} style={publish.fileText}>{form.fileName || `PDF, DOC, DOCX · Tối đa ${pdfUploadMaxMb} MB`}</Text>
        </View>
        <Text style={publish.pdfText}>Sau khi duyệt, bạn có thể đọc theo trang, xem tóm tắt và tải bản PDF.</Text>
      </Pressable>
      {!!errors.fileUrl && <Text accessibilityRole="alert" style={styles.notice}>{errors.fileUrl}</Text>}
      <Text style={publish.hint}>Tệp Word được chuyển sang PDF để đọc và tải xuống.</Text>
      <Text style={publish.hint}>Thưởng khi PDF tải lên trực tiếp được duyệt · {pdfRewardBands.map(band => band.label + ' +' + band.points).join(' · ')} EduPoints. Tối đa {pdfDailyRewardLimit} tệp được thưởng mỗi ngày.</Text>
    </> : <View style={publish.coverBox}>
      <View style={publish.coverHeader}>
        <View style={publish.coverCopy}>
          <View style={publish.aiPill}><Ionicons name="sparkles-outline" size={13} color="#DDF6A9" /><Text style={publish.aiPillText}>Điền tự động</Text></View>
          <Text accessibilityRole="header" style={publish.coverTitle}>Ảnh bìa để AI{'\n'}tự điền thông tin</Text>
          <Text style={publish.coverText}>Chụp ảnh bìa thật rõ chữ. AI sẽ đọc và điền vào biểu mẫu bên dưới.</Text>
        </View>
        <View accessible={false} importantForAccessibility="no-hide-descendants" style={publish.scanArt} pointerEvents="none">
          <View style={publish.scanHalo} />
          <Ionicons name="scan-outline" color="#DCF6A7" size={49} />
          <Ionicons name="document-text" color={palette.railHover} size={30} style={publish.scanPage} />
          <Ionicons name="sparkles" color="#E8F9B8" size={16} style={publish.scanSpark} />
        </View>
      </View>
      {!!form.cover && <Image accessibilityLabel="Ảnh tài liệu đã chọn" source={{ uri: form.cover }} resizeMode="contain" style={publish.coverPhoto} />}
      {(scanning || !!scanFeedback) && <View style={publish.row}>
        {scanning && <ActivityIndicator size="small" color="#DDF6A9" />}
        <Text accessibilityRole={scanError ? 'alert' : undefined} accessibilityLiveRegion="polite" style={publish.coverText}>
          {scanning ? 'AI đang đọc ảnh…' : scanFeedback}
        </Text>
      </View>}
      <View style={publish.row}>
        <CoverAction label={form.cover ? 'Đổi ảnh tài liệu' : 'Chọn ảnh tài liệu'} icon="folder-open-outline" disabled={scanBusy} onPress={onCover} />
        {onCamera && <CoverAction label="Chụp ảnh tài liệu" icon="camera-outline" standout disabled={scanBusy} onPress={onCamera} />}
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
        return <PublishField key={key} label={aiFields.includes(key) ? label + ' · AI' : label} value={form[key]} onChangeText={formField(key)}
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
    </View>
    </View>
  </>;
  if (page === 'preview') return <>
    <View style={publish.card}>
      {!digital && !!form.cover && <Image source={{ uri: form.cover }} style={styles.picture} resizeMode="contain" />}
      <Text style={publish.hint}>{form.subject} · {digital ? 'Tài liệu số' : category}</Text>
      <Text documentTitle style={styles.heading}>{form.title}</Text>
      <Text style={styles.price}>{type === 'sale' ? money(Number(form.cost)) + ' · Trả trực tiếp' : type === 'points' ? form.cost + ' điểm' : 'Miễn phí'}</Text>
      <Text style={styles.body}>{form.description}</Text>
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
    <Ionicons name="arrow-forward" color={palette.onAccent} size={18} style={publish.previewArrow} />
  </Pressable>;
}

function CoverAction({ label, icon, disabled, onPress, standout }: {
  label: string; icon: Icon; disabled: boolean; onPress: () => void; standout?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={[publish.coverAction, standout && publish.coverActionBright, disabled && publish.disabled]}>
    <Ionicons name={icon} color={standout ? palette.ink : palette.selected} size={15} />
    <Text style={[publish.coverActionText, standout && publish.coverActionInk]}>{label}</Text>
  </Pressable>;
}

function PublishField({ label, error, unit, multiline, ...input }: Pick<TextInputProps,
  'placeholder' | 'value' | 'onChangeText' | 'keyboardType' | 'maxLength' | 'multiline'> & { label: string; error?: string; unit?: string }) {
  return <View style={publish.field}>
    <Text style={publish.fieldLabel}>{label} <Text style={publish.required}>*</Text></Text>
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
  iconControl: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#fff', borderColor: palette.line, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center' },
  title: { color: palette.ink, fontSize: 28, lineHeight: 34, fontWeight: '700' },
  subtitle: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: palette.line, borderRadius: 17, padding: 13, gap: 8 },
  cardTitle: { color: palette.ink, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  modes: { flexDirection: 'row', gap: 4, borderRadius: 11, padding: 4, backgroundColor: palette.tint },
  mode: { flex: 1, minWidth: 0, minHeight: 51, paddingHorizontal: 4, paddingVertical: 5, gap: 4,
    justifyContent: 'center', alignItems: 'center', borderRadius: 8 },
  modeSelected: { backgroundColor: palette.primaryHover },
  modeLabel: { flexShrink: 1, color: palette.primaryHover, textAlign: 'center', fontSize: 11, fontWeight: '700', lineHeight: 14 },
  modeLabelSelected: { color: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  paperMode: { flex: 1, minWidth: 0, minHeight: 36, paddingHorizontal: 5, paddingVertical: 5, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 9, borderWidth: 1, borderColor: palette.line },
  paperSelected: { backgroundColor: palette.selected, borderColor: palette.railHover },
  paperLabel: { flexShrink: 1, textAlign: 'center', color: palette.ink, fontSize: 11, fontWeight: '700' },
  hint: { flexShrink: 1, color: palette.muted, fontSize: 12, lineHeight: 17 },
  pdfBox: { padding: 14, gap: 10, borderRadius: 17, overflow: 'hidden', backgroundColor: palette.uploadStart },
  pdfTitle: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '700' },
  pdfText: { color: '#F0FAFD', fontSize: 12, lineHeight: 18 },
  file: { backgroundColor: '#ffffff24', borderRadius: 10, padding: 10 },
  fileText: { color: '#D6F1FC', fontSize: 13, fontWeight: '600', flex: 1 },
  pill: { color: '#fff', backgroundColor: '#ffffff26', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20, fontSize: 11 },
  coverBox: { gap: 11, backgroundColor: palette.navy, borderRadius: 17, padding: 13 },
  coverHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  coverCopy: { flex: 1, minWidth: 0, gap: 4 },
  aiPill: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 4,
    backgroundColor: palette.primaryHover, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  aiPillText: { color: '#E0F7B1', fontWeight: '800', fontSize: 9, textTransform: 'uppercase' },
  coverTitle: { color: '#fff', fontSize: 19, lineHeight: 23, fontWeight: '700' },
  coverText: { flexShrink: 1, color: palette.selected, fontSize: 12, lineHeight: 17 },
  scanArt: { width: 78, height: 78, borderRadius: 39, backgroundColor: palette.primaryHover, alignItems: 'center', justifyContent: 'center' },
  scanHalo: { position: 'absolute', top: 8, left: 8, right: 8, bottom: 8, borderRadius: 32, borderWidth: 1, borderStyle: 'dotted', borderColor: palette.primary },
  scanPage: { position: 'absolute', transform: [{ rotate: '-13deg' }] },
  scanSpark: { position: 'absolute', right: 6, top: 6 },
  coverPhoto: { width: '100%', height: 144, borderRadius: 11, backgroundColor: palette.line },
  coverAction: { flex: 1, minWidth: 0, minHeight: 37, paddingHorizontal: 6, paddingVertical: 6, borderRadius: 9,
    borderWidth: 1, borderColor: palette.muted, backgroundColor: palette.primaryHover, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  coverActionBright: { borderColor: '#D4EBA2', backgroundColor: '#DCF4AE' },
  coverActionText: { color: '#fff', textAlign: 'center', flexShrink: 1, fontSize: 11, fontWeight: '800' },
  coverActionInk: { color: palette.ink },
  disabled: { opacity: 0.48 },
  field: { gap: 4 },
  fieldLabel: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: palette.ink },
  required: { color: '#AA412F' },
  inputBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: palette.search, borderRadius: 9, borderWidth: 1, borderColor: palette.line },
  input: { flex: 1, minWidth: 0, minHeight: 38, paddingHorizontal: 10, paddingVertical: 7, fontSize: 14, color: palette.ink },
  multiline: { minHeight: 66, textAlignVertical: 'top' },
  unit: { marginRight: 8, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: palette.line, fontSize: 10, fontWeight: '800', color: palette.primaryHover },
  inputError: { borderColor: '#BF5B4D' },
  error: { color: '#9E3629', fontSize: 12, lineHeight: 16 },
  range: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 3 },
  previewButton: { minHeight: 45, borderRadius: 12, backgroundColor: palette.reader, paddingHorizontal: 30, justifyContent: 'center', alignItems: 'center' },
  previewLabel: { color: palette.onAccent, textAlign: 'center', fontSize: 14, fontWeight: '800' },
  previewArrow: { position: 'absolute', right: 15 },
});
