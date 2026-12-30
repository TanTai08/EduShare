// Hiển thị các chỉ số đánh giá kiểm duyệt AI.
import { View } from 'react-native';
import { Text } from '../components/Typography';
import { useData } from './data';
import { displayDate, periodQuery, vnToday, type Period } from './dateSelection';
import { PeriodSelect } from './PeriodSelect';
import { layout } from './layout';
import { number, type Api } from './models';
import { heading, keyValue, renderResult } from './screenParts';
import { Action, Empty, MetricGrid, Panel, s } from './ui';

type Day = { date: string; total: number; auto: number; failed: number; elapsed: number };
type Report = {
  from: string; to: string; daily: Day[];
  flags: { _id: string; count: number }[];
  tiers: { _id: number; count: number }[];
};
const flags: Record<string,string> = {
  duplicate: 'Nghi trùng tài liệu', repeated: 'Trang lặp', sparse: 'Trang ít chữ hoặc trắng',
  content: 'Nội dung', quality: 'Chất lượng', mismatch: 'Sai tiêu đề hoặc môn',
};
const tiers = ['Đề xuất duyệt', 'Cần kiểm tra', 'Ưu tiên cao', 'Tạm giữ'];
const rate = (a: number, b: number) => b ? (100*a/b).toFixed(1).replace('.',',')+'%' : '—';
const periodLabel = (r: Report) => displayDate(vnToday(Date.parse(r.from)))+' – '+displayDate(vnToday(Date.parse(r.to)-1));
const riskRows = (r: Report) => tiers.map((label,i) => ({
  label, count: r.tiers.find(v=>v._id===i)?.count ?? 0,
}));
function csv(r: Report): (string|number)[][] {
  return [
    ['Hiệu quả kiểm duyệt AI',periodLabel(r)], ['Đơn vị','Lượt xử lý, gồm quét lại, loại trừ bài demo'],
    ['Ngày (giờ Việt Nam)','Lượt xử lý','Tự duyệt','Chuyển admin (gồm lỗi)','Lỗi','Tỷ lệ tự duyệt','Trung bình (ms)'],
    ...r.daily.map(d=>[d.date,d.total,d.auto,d.total-d.auto,d.failed,rate(d.auto,d.total),Math.round(d.elapsed/d.total)]),
    [],['Phân loại thành công','Lượt'],...riskRows(r).map(v=>[v.label,v.count]),
    [],['Dấu hiệu (có thể trùng nhau)','Lượt'],...r.flags.map(v=>[flags[v._id],v.count]),
  ];
}

export function ScreeningStats({api,version,period,setPeriod,desktop,columns,busy,download,update}: {
  api: Api; version: number; period: Period; setPeriod: (v:Period)=>void;
  desktop: boolean; columns: boolean; busy: boolean; update: ()=>void;
  download:(rows:(string|number)[][])=>void;
}) {
  const report=useData<Report>(api,'/admin/screening/metrics?'+periodQuery(period),version);
  return <>
    {heading('Hiệu quả AI','Theo ngày hoàn tất kiểm duyệt · Giờ Việt Nam',
      report.data?.daily.length ? <Action label="Xuất CSV" icon="download-outline" kind="strong"
        disabled={busy} onPress={()=>download(csv(report.data!))}/> : undefined)}
    <PeriodSelect value={period} change={setPeriod} allowAll={false}/>
    {renderResult(report,r=>{
      const sum=(k:Exclude<keyof Day,'date'>)=>r.daily.reduce((n,d)=>n+d[k],0);
      const total=sum('total'), auto=sum('auto'), failed=sum('failed');
      if(!total) return <Panel><Empty label="Chưa ghi nhận lượt xử lý trong kỳ này."/>
        <Text style={s.muted}>Thống kê bắt đầu từ khi cập nhật API. Bài demo được loại trừ.</Text></Panel>;
      return <>
        <Text style={s.muted}>{periodLabel(r)} · Tính cả lượt quét lại, loại trừ bài demo.</Text>
        <MetricGrid wide={desktop} highlight={1} items={[
          {title:'Lượt xử lý',value:total,icon:'documents-outline'},
          {title:'Tự duyệt',value:auto,hint:rate(auto,total)+' tổng lượt',icon:'checkmark-circle-outline'},
          {title:'Chuyển admin',value:total-auto,hint:'Gồm '+number(failed)+' lượt lỗi',icon:'people-outline'},
          {title:'Trung bình',value:(sum('elapsed')/total/1000).toFixed(2).replace('.',',')+' giây',icon:'time-outline'},
        ]}/>
        <View style={[layout.split,columns && layout.splitRow]}>
          <View style={columns && s.flex}><Panel title="Kết quả phân loại" subtitle="Theo điểm và cảnh báo, loại trừ lượt lỗi.">
            {riskRows(r).map(v=><View style={s.stack} key={v.label}>
              {keyValue(v.label,number(v.count))}
              <View style={layout.progressTrack}><View style={[layout.progressBar,{width:`${100*v.count/(total-failed||1)}%`}]}/></View>
            </View>)}
          </Panel></View>
          <View style={columns && s.flex}><Panel title="Dấu hiệu rủi ro" subtitle="Một lượt có thể có nhiều dấu hiệu.">
            {r.flags.length ? r.flags.map(v=><View key={v._id}>{keyValue(flags[v._id],number(v.count))}</View>)
              : <Empty label="Chưa ghi nhận dấu hiệu rủi ro."/>}
            <Text style={s.muted}>Nội dung, chất lượng và sai môn được tính khi từng tiêu chí đạt ít nhất 50 điểm.</Text>
          </Panel></View>
        </View>
        <Panel title="Tỷ lệ tự duyệt theo ngày" subtitle="Tối đa 7 ngày có dữ liệu gần nhất. CSV gồm toàn bộ kỳ.">
          {r.daily.slice(-7).reverse().map(d=><View key={d.date} style={s.stack}>
            {keyValue(displayDate(d.date),d.auto+' / '+d.total+' lượt · '+rate(d.auto,d.total))}
            <View style={layout.progressTrack}><View style={[layout.progressBar,{width:`${100*d.auto/d.total}%`}]}/></View>
          </View>)}
        </Panel>
      </>;
    },update)}
  </>;
}
