import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { listingCategory, listingTextFields, listingTextKeys, printedListingCategories, type ListingType } from '../../../../../../packages/contracts';
import { Button, Field, PanelGradient, Segments } from '../../ui';
import { styles } from '../../styles';
import { money, type blank } from '../../models';
import type { PublishErrors } from './validation';

export function PublishScreen({ page, region, school, form, aiFields, errors, type, formField, chooseType, onCover, onCamera, onReadCover, onPickPdf,
  scanBusy, scanning, scanError, scanFeedback,
  onSubmit, onEdit, onMine }: {
  page: 'publish' | 'preview' | 'posted'; region: string; school?: string; form: typeof blank; aiFields: string[]; errors: PublishErrors; type: ListingType;
  formField: (key: keyof typeof blank) => (value: string) => void; chooseType: (type: ListingType) => void;
  onCover: () => void; onCamera?: () => void; onReadCover: () => void; onPickPdf: () => void;
  scanBusy: boolean; scanning: boolean; scanError: boolean; scanFeedback: string;
  onSubmit: () => void; onEdit: () => void; onMine: () => void;
}) {
  const digital = type === 'digital';
  const category = listingCategory(type, form.category);
  if (page === 'publish') return <>
    <Segments value={type} change={chooseType} items={[
      { id: 'digital', label: 'PDF miễn phí' }, { id: 'sale', label: 'Bản bán in' }, { id: 'points', label: 'Đổi điểm' },
    ]} />
    {digital && <>
      <Pressable accessibilityRole="button" accessibilityLabel="Chọn tệp PDF" onPress={onPickPdf} style={publish.pdfBox}>
        <PanelGradient from="#083344" to="#0D7490" />
        <View style={publish.row}><Ionicons name="cloud-upload-outline" color="#FDE68A" size={20} />
          <Text style={publish.pdfTitle}>Tải lên File PDF Toàn văn</Text>
          <Text style={publish.pill}>{form.fileName ? 'Đổi file' : 'Chọn file'}</Text>
        </View>
        <View style={[publish.row, publish.file]}>
          <Ionicons name="document-text-outline" color="#BAE6FD" size={16} />
          <Text numberOfLines={1} style={publish.fileText}>{form.fileName || 'Chưa chọn PDF · Tối đa 3 MB'}</Text>
        </View>
        <View style={publish.row}><Ionicons name="sparkles-outline" color="#FDE68A" size={17} />
          <Text style={publish.pdfText}>Hệ thống AI sẽ đọc file PDF để tạo <Text style={publish.emphasis}>Tóm tắt TL;DR</Text> và <Text style={publish.emphasis}>Quiz ôn thi 3 câu</Text> sau khi tài liệu được duyệt.</Text>
        </View>
      </Pressable>
      {!!errors.fileUrl && <Text accessibilityRole="alert" style={styles.notice}>{errors.fileUrl}</Text>}
    </>}
    {!digital && <View style={publish.coverBox}>
      <PanelGradient from="#0F3D2E" to="#1B7F5A" />
      <View style={publish.row}><Ionicons name="sparkles-outline" color="#FBBF24" size={21} />
        <Text style={publish.pdfTitle}>Ảnh bìa để AI tự điền</Text>
        {form.cover.startsWith('data:') && <Pressable accessibilityRole="button" onPress={onReadCover} disabled={scanBusy}
          style={[publish.scan, scanBusy && publish.disabled]}><Text style={styles.bold}>Quét lại</Text></Pressable>}
      </View>
      {!!form.cover && <Image accessibilityLabel="Ảnh tài liệu đã chọn" source={{ uri: form.cover }} style={styles.picture} />}
      {scanning ? <View style={publish.row}><ActivityIndicator size="small" color="#FDE68A" />
        <Text accessibilityLiveRegion="polite" style={publish.pdfText}>AI đang đọc ảnh…</Text>
      </View> : <Text accessibilityRole={scanError ? 'alert' : undefined} accessibilityLiveRegion="polite" style={publish.pdfText}>
        {scanFeedback || 'Chọn ảnh bìa thật, rõ chữ. AI sẽ tự điền thông tin đọc được.'}
      </Text>}
      <View style={styles.wrap}>
        <Button caption={form.cover ? 'Đổi ảnh tài liệu' : 'Chọn ảnh tài liệu'} alt onPress={onCover} disabled={scanBusy} />
        {onCamera && <Button caption="Chụp ảnh tài liệu" alt onPress={onCamera} disabled={scanBusy} />}
      </View>
      {!!errors.cover && <Text accessibilityRole="alert" style={styles.notice}>{errors.cover}</Text>}
    </View>}
    <Field appearance="site" label={aiFields.includes('title') ? 'Tên tài liệu · AI' : 'Tên tài liệu'} value={form.title}
      placeholder={digital ? 'Ví dụ: Đề cương ôn tập Mạng máy tính' : 'Ví dụ: Giáo trình Mạng máy tính'}
      change={formField('title')} error={errors.title} maxLength={listingTextFields.title.max} />
    {listingTextKeys.filter(key => key !== 'title').map(key => {
      const { label, max } = listingTextFields[key];
      return <Field key={key} appearance="site" label={aiFields.includes(key) ? label + ' · AI' : label} value={form[key]}
        change={formField(key)} error={errors[key]} multiline={key === 'description'} maxLength={max} />;
    })}
    {digital ? <View style={publish.visibility}>
      <View style={styles.flex}><Text style={styles.small}>Danh mục</Text>
        <Text style={publish.range}>{category}</Text></View>
      <Ionicons name="pricetag-outline" color="#1B7F5A" size={20} />
    </View> : <View style={publish.categoryPanel}>
      <Text style={styles.small}>{aiFields.includes('category') ? 'Danh mục · AI' : 'Danh mục'}</Text>
      <View style={styles.wrap}>{printedListingCategories.map(item => <Pressable key={item} accessibilityRole="button"
        accessibilityState={{ selected: category === item }} aria-pressed={category === item} onPress={() => formField('category')(item)}
        style={[publish.categoryOption, category === item && publish.categoryActive]}>
        <Text style={[styles.bold, category === item && publish.categoryActiveText]}>{item}</Text>
      </Pressable>)}</View>
    </View>}
    {!digital && <>
      <Field appearance="site" label="Tình trạng độ mới sách vật lý" placeholder="Ví dụ: Mới 95%, không viết vẽ"
        value={form.condition} change={formField('condition')} error={errors.condition} maxLength={180} />
      <Field appearance="site" label={type === 'sale' ? 'Giá bán (VNĐ)' : 'Số điểm quy đổi'} keyboardType="numeric"
        value={form.cost} change={formField('cost')} error={errors.cost} />
    </>}
    <View style={publish.visibility}>
      <View style={styles.flex}><Text style={styles.small}>Phạm vi hiển thị</Text>
        <Text style={publish.range}>{digital ? 'Mở khóa Toàn quốc (63 Tỉnh/Thành)' :
          'Giao nhận nội vùng ' + [region, school].filter(Boolean).join(' · ')}</Text></View>
      <Ionicons name={digital ? 'globe-outline' : 'location-outline'} color={digital ? '#0D7490' : '#1B7F5A'} size={20} />
    </View>
  </>;
  if (page === 'preview') return <>{!digital && !!form.cover && <Image source={{ uri: form.cover }} style={styles.picture} />}<Text style={styles.heading}>{form.title}</Text><Text>{form.subject} · {category}</Text><Text>{form.description}</Text><Text style={styles.price}>{type === 'sale' ? money(Number(form.cost)) + ' · Trả trực tiếp' : type === 'points' ? form.cost + ' điểm' : 'Miễn phí'}</Text><Button caption="Gửi bài để duyệt" onPress={onSubmit} /><Button caption="Chỉnh sửa" alt onPress={onEdit} /></>;
  return <View style={styles.hero}><Ionicons name="checkmark-circle" size={50} color="#287248" /><Text style={styles.heading}>Tài liệu đang chờ duyệt</Text><Button caption="Bài đăng của tôi" onPress={onMine} /></View>;
}


const publish = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  pdfBox: { padding: 14, gap: 10, borderRadius: 17, overflow: 'hidden', backgroundColor: '#0C576F' },
  pdfTitle: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '800' },
  pdfText: { flexShrink: 1, color: '#F0FAFD', fontSize: 12, lineHeight: 18 },
  file: { backgroundColor: '#ffffff24', borderRadius: 10, padding: 10 },
  fileText: { color: '#BAE6FD', fontSize: 13, fontWeight: '600', flex: 1 },
  emphasis: { fontWeight: '700' },
  range: { color: '#1B7F5A', fontSize: 13, fontWeight: '700', marginTop: 3 },
  scan: { backgroundColor: '#E59A24', borderRadius: 14, paddingHorizontal: 9, paddingVertical: 6 },
  disabled: { opacity: 0.46 },
  pill: { color: '#fff', backgroundColor: '#ffffff26', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20, fontSize: 11 },
  coverBox: { gap: 9, backgroundColor: '#0F3D2E', borderRadius: 16, padding: 12, overflow: 'hidden' },
  visibility: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 13,
    padding: 12, borderWidth: 1, borderColor: '#DAE9E1' },
  categoryPanel: { gap: 8, backgroundColor: '#fff', borderRadius: 13, padding: 12, borderWidth: 1, borderColor: '#DAE9E1' },
  categoryOption: { minHeight: 40, justifyContent: 'center', backgroundColor: '#EDF5EF', borderRadius: 12, paddingHorizontal: 10 },
  categoryActive: { backgroundColor: '#1B7F5A' },
  categoryActiveText: { color: '#fff' },
});
