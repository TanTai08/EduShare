import { Evidence } from './Screening';
import { createElement, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { listingLabels } from '../../../../packages/contracts';
import { PostRow } from './PostRow';
import { Text,View } from 'react-native';
import { type Overview,type Page,type Post,type Stats,dateTime,labels,number,price,shortId } from './models';
import { Action,Avatar,Choices,Cover,Empty,Field,MetricGrid,Pagination,Panel,Pill,Search,s } from './ui';
import { layout } from './layout';
import { headings } from './navigation';
import { check,heading,keyValue,options,renderResult,tableHead,type Resource } from './screenParts';

const postFilters = ['pending', 'approved', 'revision', 'rejected', 'removed'];

export function ModerationScreen({ controls, scoped, desktop, overview, stats, busy, postStatus, query, showFilters, ascending, category, postType, posts, selected, page, limit,
  onStatus, search, toggleFilters, toggleOrder, onCategory, onType, bulkApprove, onSelect, openPost, pageTo, postsExport, update }: {
  controls: ReactNode; scoped: boolean; desktop: boolean; overview?: Overview; stats: Resource<Stats>; busy: boolean; postStatus: string; query: string; showFilters: boolean; ascending: boolean;
  category: string; postType: string; posts: Resource<Page<Post>>; selected: string[]; page: number; limit: number;
  onStatus: (key: string) => void; search: (value: string) => void; toggleFilters: () => void; toggleOrder: () => void;
  onCategory: (key: string) => void; onType: (key: string) => void; bulkApprove: () => void;
  onSelect: (id: string) => void; openPost: (id: string) => void; pageTo: (next: number) => void; postsExport: () => void; update: () => void;
}) {
  const result = <T,>(resource: Resource<T>, render: (value: T) => ReactNode) => renderResult(resource, render, update);
  return <>
    {heading(desktop?'Duyệt bài đăng':'Duyệt bài', desktop?headings.posts.subtitle:undefined, <Action label="Xuất danh sách" kind="strong" icon="download-outline" disabled={busy} onPress={postsExport} />)}
    {controls}
    {desktop && overview && <MetricGrid wide items={[
      { icon: 'time-outline', title: 'Chờ duyệt', value: overview.pending }, { icon: 'today-outline', title: 'Bài gửi hôm nay còn chờ', value: overview.pendingToday },
      { icon: 'checkmark-circle-outline', title: scoped?'Đã duyệt':'Đã duyệt trong 7 ngày', value: scoped?overview.approved:stats.data?.posts.count ?? '—' }, { icon: 'create-outline', title: 'Yêu cầu chỉnh sửa', value: overview.revision },
    ]} />}
    <Panel>
      <Choices horizontal={!desktop} options={[{ key: '', label: 'Tất cả' }, ...postFilters.map(key => ({ key, label: labels[key] + (key === 'pending' && overview ? ' (' + number(overview.pending) + ')' : '') }))]}
        selected={postStatus} choose={onStatus} />
      <View style={desktop ? s.row : s.stack}>
      <View style={desktop && s.flex}><Search value={query} onChange={search} placeholder="Tìm tên tài liệu, người đăng…" /></View>
      <View style={s.wrap}>
        {desktop && <Action label="Bộ lọc" icon="options-outline" onPress={toggleFilters} />}
        <Action label={ascending ? 'Cũ nhất ↑' : 'Mới nhất ↓'} onPress={toggleOrder} />
      </View>
      </View>
      {showFilters && <View style={s.stack}>
        <Text style={s.label}>DANH MỤC</Text><Choices options={options(['', ...(overview?.categories || [])])} selected={category} choose={onCategory} />
        <Text style={s.label}>HÌNH THỨC</Text><Choices options={[{ key: '', label: 'Tất cả' }, ...Object.entries(listingLabels).map(([key, label]) => ({ key, label }))]}
          selected={postType} choose={onType} />
      </View>}
      {result(posts, value => <>
        {(postStatus === 'pending' || postStatus === '') && !!value.rows.length && (desktop || selected.length>0) && <View style={layout.bulk}>
          <Text style={[s.muted, s.flex]}>{selected.length ? 'Đã chọn ' + selected.length + ' bài' + ' · Chỉ duyệt sau khi kiểm tra.' : 'Chỉ chọn các bài đã kiểm tra nội dung và danh mục.'}</Text>
          {!!selected.length && <Action label="Duyệt bài đã chọn" kind="strong" disabled={busy} onPress={bulkApprove} />}
        </View>}
        {desktop && !!value.rows.length && tableHead(['TÀI LIỆU', 'NGƯỜI ĐĂNG', 'HÌNH THỨC', 'THỜI GIAN GỬI', 'THAO TÁC'])}
        {value.rows.length ? value.rows.map(item => <PostRow key={item.id} item={item} desktop={desktop} selected={selected.includes(item.id)} showStatus={!postStatus} onSelect={() => onSelect(item.id)} onOpen={() => openPost(item.id)} />) : <Empty label="Không tìm thấy bài đăng." />}
        <Pagination page={page} limit={limit} total={value.total} go={pageTo} />
      </>)}
    </Panel>
  </>;
}

export function PostDetail({ item, retry,compare, columns, desktop, fromSchool, fromReport, backPost, pdfPreview, busy, previewPdf, checked, toggleCheck, note, setNote, decidePost }: {
  item: Post; retry:()=>void; compare:(item:Post)=>void; columns: boolean; desktop: boolean; fromSchool?: boolean; fromReport: boolean; backPost: () => void; pdfPreview?: { id: string; url: string };
  busy: boolean; previewPdf: (inline?: boolean) => void; checked: string[]; toggleCheck: (label: string) => void;
  note: string; setNote: (note: string) => void; decidePost: (decision: string, verifiedContentPages?: number) => void;
}) {
  const wordFile = item.fileFormat === 'doc' || item.fileFormat === 'docx';
  const [verifiedPages, setVerifiedPages] = useState('');
  const manual = verifiedPages.trim();
  const validPages = !manual || /^\d{1,3}$/.test(manual) && Number(manual) <= 150;
  const checks = ['Nội dung hoặc tệp đính kèm rõ ràng', 'Tiêu đề và danh mục phù hợp',
    ...(item.type === 'digital' && !wordFile ? ['Đã kiểm tra nội dung trùng, trang lặp và tài liệu bị chia nhỏ'] : [])];
  return <>
    <View style={{ alignSelf: 'flex-start' }}><Action label={fromSchool ? 'Về chi tiết trường' : fromReport ? 'Về báo cáo' : 'Về hàng chờ duyệt'} icon="arrow-back" kind="text" onPress={backPost} /></View>
    {heading(item.title, shortId(item.id, 'TL') + ' · ' + dateTime(item.submittedAt || item.createdAt), <Pill value={item.status} />)}
    <View style={[layout.split, columns && layout.splitRow]}>
      <View style={columns && { flex: 1.3 }}><Panel title={item.type === 'digital' ? (wordFile ? 'Tệp Word' : 'Xem trước tài liệu') : 'Ảnh bìa tài liệu'} subtitle={item.fileName || (item.fileUrl ? 'Liên kết PDF' : undefined)}>
        {Platform.OS === 'web' && pdfPreview?.id === item.id
          ? createElement('iframe', { src: pdfPreview.url, title: 'Xem trước PDF ' + item.title, referrerPolicy: 'no-referrer',
            style: { width: '100%', height: columns ? 610 : 390, border: 0, borderRadius: 9 } })
          : <Cover post={item} large />}
        {!!(item.fileName || item.fileUrl) && <View style={s.wrap}>
          {Platform.OS === 'web' && !item.fileUrl && !wordFile && <Action label="Xem PDF tại đây" icon="document-text-outline" disabled={busy} onPress={() => previewPdf(true)} />}
          <Action label={wordFile ? "Tải tệp Word" : "Mở PDF ↗"} icon="open-outline" disabled={busy} onPress={() => previewPdf()} />
        </View>}
      </Panel>
      <View style={{height:14}}/><Panel title="Thông tin bài đăng">
        <View style={s.row}><Avatar person={item.owner} /><View style={s.flex}><Text style={s.bold}>{item.owner?.name || 'Người dùng'}</Text><Text style={s.muted}>{item.owner?.school}</Text></View></View>
        {keyValue('Danh mục', [item.category, item.subject].filter(Boolean).join(' / '))}
        {keyValue('Hình thức', listingLabels[item.type] + ' · ' + price(item))}
        {keyValue('Khu vực', item.owner?.region)}
        <Text style={s.body}>{item.description}</Text>
      </Panel></View>
      <View style={[s.stack,columns && s.flex]}><Evidence item={item} retry={retry} preview={compare}/>
    {item.status === 'pending' ? <Panel title="Quyết định kiểm duyệt" subtitle="Quyết định được lưu vào nhật ký và hiển thị trong thông báo của người đăng.">
      <View style={s.stack}>{checks.map(label => <View key={label}>{check(label, checked.includes(label), () => toggleCheck(label))}</View>)}</View>
      {item.type === 'digital' && !item.fileUrl && !wordFile && <>
        <Field label="Số trang học liệu đã kiểm tra (tùy chọn)" value={verifiedPages} onChange={setVerifiedPages} />
        <Text style={s.muted}>Để trống để đếm tự động. Với bản scan hoặc tệp có trang bìa, nhập số trang học liệu đã kiểm tra, bỏ trang trắng và trang lặp. Nhập 0 nếu tệp không đủ điều kiện thưởng.</Text>
      </>}
      <Field label="Ghi chú hoặc lý do" multiline value={note} onChange={setNote} />
      <View style={s.wrap}>
        <Action label="Từ chối" kind="danger" disabled={busy || !note.trim()} onPress={() => decidePost('rejected')} />
        <Action label="Yêu cầu sửa" disabled={busy || !note.trim()} onPress={() => decidePost('revision')} />
        <Action label="Phê duyệt" icon="checkmark" kind="strong" disabled={busy || !validPages || checked.length !== checks.length} onPress={() => decidePost('approved', manual ? Number(manual) : undefined)} />
      </View>
    </Panel> : <Panel title="Nhật ký kiểm duyệt">
      {item.history?.length ? item.history.map(entry => <View key={entry._id} style={layout.priority}>
        <Pill value={entry.action} /><View style={s.flex}><Text style={s.muted}>{dateTime(entry.createdAt)}</Text>{!!entry.note && <Text style={s.body}>{entry.note}</Text>}</View>
      </View>) : <Text style={s.body}>{item.feedback || 'Chưa có nhật ký cho bài đăng này.'}</Text>}
    </Panel>}
      </View>
    </View>
  </>;
}
