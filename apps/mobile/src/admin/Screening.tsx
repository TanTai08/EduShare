import {useState} from 'react';
import { Text,View } from 'react-native';
import { useData,useDebounced } from './data';
import { type Api,type Page,type Post,dateTime } from './models';
import { Action,Choices,Empty,Field,MetricGrid,Pagination,Panel,Pill,Search,s } from './ui';
import { heading,keyValue,renderResult } from './screenParts';
import { layout } from './layout';

const weights={content:'Nội dung',duplicate:'Trùng lặp',fraud:'Gian lận điểm',quality:'Chất lượng',history:'Lịch sử',mismatch:'Sai tiêu đề hoặc môn'};
const limits={maxAuto:'Điểm tự duyệt tối đa',high:'Ưu tiên cao từ',hold:'Tạm giữ từ',similar:'Nghi trùng (%)',verySimilar:'Rất giống (%)',sample:'Kiểm tra ngẫu nhiên (%)'};
const modes={off:'Tạm dừng',shadow:'Thử nghiệm',auto:'Tự duyệt'};
type Mode=keyof typeof modes;
type Scores=Record<keyof typeof weights,number>;
type Settings=Record<keyof typeof limits,number>&{mode:Mode;weights:Scores};
type Policy={version:number;settings:Settings;initial:Settings;ready:boolean};
export type Job={state:string;sampled:boolean;auto:boolean;priority:number;configVersion:number;
  result?:{score?:number;valid?:number;duplicate:number;match?:string;reasons:string[];scores?:Scores}};
type Queue=Page<{id:string;title:string;name:string;status:string;job?:Job;updatedAt:string}>&{mode:Mode;counts:{total:number;auto:number;pending:number;high:number}};
type Props={api:Api;version:number;update:()=>void;desktop:boolean};
const choices=(values:Record<string,string>)=>Object.entries(values).map(([key,label])=>({key,label}));
function verdict(job?:Job){
  if(!job) return 'Chưa quét';
  if(job.auto) return 'AI đã duyệt';
  if(job.sampled) return 'Kiểm tra mẫu';
  if(!job.result) return job.state==='running'?'Đang quét':job.state==='queued'?'Chờ quét':'Đã đóng';
  return ['Đề xuất duyệt','Cần kiểm tra','Ưu tiên cao','Tạm giữ'][job.priority];
}
const scanningQueue = (data: Queue) => data.mode !== 'off' &&
  data.rows.some(row => row.job?.state === 'queued' || row.job?.state === 'running');

export function Screening({api,version,update,desktop,open}:Props&{open:(id:string)=>void}){
  const [filter,setFilter]=useState('pending'),[page,setPage]=useState(1),[q,search]=useState('');
  const data=useData<Queue>(api,'/admin/screening?filter='+filter+'&page='+page+'&q='+encodeURIComponent(useDebounced(q)),version,scanningQueue);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const rows=data.data?.rows||[];
  const ids=rows.filter(row=>row.status==='pending'&&!row.job).map(row=>row.id);
  async function scan(){
    setBusy(true);
    try{
      const result=await api<{queued:number}>('/admin/screening/batch','POST',{ids});
      setMessage('Đã đưa '+result.queued+' bài vào hàng đợi. Admin quyết định duyệt.');
      update();
    }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
  }
  return <>
    {heading('Kiểm duyệt AI','Ưu tiên các bài có rủi ro cao.',<Action label="Cập nhật" icon="refresh" onPress={update}/>)}
    {data.data && <MetricGrid wide={desktop} items={[
      {title:'Tổng bài',value:data.data.counts.total},{title:'AI đã duyệt',value:data.data.counts.auto},
      {title:'Đang chờ',value:data.data.counts.pending},{title:'Ưu tiên cao và tạm giữ',value:data.data.counts.high}]}/>}
    <Panel title="Hàng đợi" subtitle={data.data && 'Chế độ · '+modes[data.data.mode]}>
      <Choices options={choices({pending:'Cần xử lý',high:'Rủi ro cao',sample:'Kiểm tra mẫu',auto:'AI đã duyệt',history:'Lịch sử'})}
        selected={filter} choose={v=>{setFilter(v);setPage(1)}}/>
      <Search value={q} onChange={v=>{search(v);setPage(1)}} placeholder="Tìm bài hoặc người đăng"/>
      {renderResult(data,d=><>
        {message!=='' && <Text style={s.body}>{message}</Text>}
        {d.mode==='off' && <Text style={s.body}>Đang tạm dừng. Bật Thử nghiệm trong Cấu hình AI để quét.</Text>}
        {ids.length>0 && <Action label={'Quét '+ids.length+' bài chưa quét trên trang này'} kind="strong" disabled={busy||d.mode==='off'} onPress={scan}/>}
        {!d.rows.length && <Empty label="Không có bài phù hợp."/>}
        {d.rows.map(row=><View key={row.id} style={[layout.tableRow,!desktop&&layout.mobileRow]}>
          <View style={desktop&&s.flex}><Text style={s.bold}>{row.title}</Text><Text style={s.muted}>{row.name} · {dateTime(row.updatedAt)}</Text></View>
          <View style={desktop&&s.flex}><Text style={s.bold}>{verdict(row.job)} · {row.job?.result?.score??'—'}/100</Text>
            <Text style={s.muted} numberOfLines={2}>{row.job?.result?.reasons[0]}</Text></View>
          <Pill value={row.status}/><Action label="Xem" onPress={()=>open(row.id)}/>
        </View>)}
        <Pagination page={page} go={setPage} total={d.total} limit={10}/>
      </>,update)}
    </Panel>
  </>;
}
export function Evidence({item,retry,preview}:{item:Post;retry:()=>void;preview:(item:Post)=>void}){
  const job=item.job,result=job?.result;
  return <Panel title={verdict(job)} subtitle={result?'Rủi ro · '+(result.score??'—')+'/100 · Cấu hình v'+job?.configVersion:undefined}>
    {result?.reasons.map((reason,j)=><Text key={j} style={s.body}>{reason}</Text>)}
    {result?.valid!=null && keyValue('Trang chữ đủ điều kiện sơ bộ',String(result.valid))}
    {result?.scores && <View style={s.wrap}>{choices(weights).filter(k=>item.type==='digital'||k.key!=='fraud').map(k=>
      <Text key={k.key} style={s.muted}>{k.label} · {result.scores![k.key as keyof Scores]}</Text>)}</View>}
    {item.match && <View style={s.stack}><Text style={s.bold}>Đối chiếu · {item.match.title} ({result?.duplicate}%)</Text>
      <Text style={s.muted}>{item.match.owner?.name} · {item.match.subject}</Text>
      {item.match.fileName && <Action label="Mở tệp đối chiếu" onPress={()=>preview(item.match!)}/>}</View>}
    {item.status==='pending' && !['queued','running'].includes(job?.state||'') && <Action label="Đưa vào hàng đợi quét" onPress={retry}/>}
  </Panel>
}
export function PolicyScreen(props:Props){
  const result=useData<Policy>(props.api,'/admin/screening/config',props.version);
  return renderResult(result,data=><Editor {...props} data={data}/>,props.update);
}
function Editor({api,data,update,desktop}:Props&{data:Policy}){
  const [v,set]=useState(data.settings),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const total=Object.values(v.weights).reduce((x,y)=>x+y,0);
  async function save(){
    setBusy(true);
    try {await api('/admin/screening/config','POST',{version:data.version,settings:v}); update();}
    catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  const fields=(group:typeof weights|typeof limits,isWeight:boolean)=>choices(group).map(({key,label})=>{
    const n=isWeight?v.weights[key as keyof Scores]:v[key as keyof typeof limits];
    return <Field key={key} label={label} value={Number.isNaN(n)?'':String(n)} onChange={raw=>{
      if(!/^\d{0,3}$/.test(raw))return;
      const value=raw?Number(raw):NaN;
      set(isWeight?{...v,weights:{...v.weights,[key]:value}}:{...v,[key]:value});
    }}/>
  });
  return <>{heading('Cấu hình AI','Phiên bản '+data.version+' · '+(data.ready?'Đã cấu hình khóa Gemini':'Thiếu GEMINI_API_KEY, cần admin duyệt thủ công'))}
    <Panel title="Chế độ kiểm duyệt"><Choices options={choices(modes)} selected={v.mode} choose={mode=>set({...v,mode:mode as Mode})}/>
      <Text style={s.body}>Thử nghiệm chỉ ghi đề xuất. Khi bật tự duyệt, bài đạt điều kiện trong hàng đợi có thể được công khai và thưởng điểm. Bài lỗi hoặc chưa kiểm tra đủ luôn chuyển admin.</Text>
    </Panel>
    <View style={[layout.split,desktop&&layout.splitRow]}>
      <View style={s.flex}><Panel title="Phân cấp rủi ro">{fields(limits,false)}</Panel></View>
      <View style={s.flex}><Panel title={'Trọng số · '+(total||0)+'%'} subtitle="Bản in bỏ tiêu chí gian lận trang và chuẩn hóa các trọng số còn lại.">{fields(weights,true)}</Panel></View>
    </View>
    {!!error&&<Text style={{color:'#a32828'}}>{error}</Text>}
    <View style={s.wrap}><Action label="Tải lại" onPress={update}/><Action label="Mặc định" onPress={()=>set(data.initial)}/>
      <Action label="Lưu cấu hình" disabled={busy||total!==100} kind="strong" onPress={save}/></View>
  </>
}
