import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { models } from '../../models.js';
import { decidePost, inspectPendingPdf } from '../admin/routes.js';
import { prepareStudy } from '../study/content.js';
import { analyze } from './analysis.js';
import { config } from './queue.js';
import type { gemini } from '../ai/gemini.js';

// A lease permits recovery after a restart. Every write checks the token and document revision.
export async function processNext(ask?:typeof gemini) {
  const {settings,version}=await config();
  if(settings.mode==='off') return false;
  const token=randomUUID();
  const job=await models.moderationJobs.findOneAndUpdate({$or:[{state:'queued'},{state:'running',lease:{$lt:new Date()}}]},
    {state:'running',token,lease:new Date(Date.now()+180000)}, {sort:{updatedAt:1},new:true});
  if(!job) return false;
  const id=job.id, guard={_id:id,token,state:'running'};
  const unchanged={_id:id,status:'pending',updatedAt:job.revision};
  try {
    const doc=await models.docs.findOne(unchanged).select('+pdf +storedPdfUrl');
    if(!doc) {
      await models.moderationJobs.updateOne(guard,{state:'obsolete'});
      return true;
    }
    const {result,vector}=await analyze(doc,settings,ask);
    const sampled=!job.reviewOnly && !result.priority && settings.mode==='auto' && Math.random()*100<settings.sample;
    const auto=!job.reviewOnly && !result.priority && settings.mode==='auto' && !sampled;
    const inspection=auto?await inspectPendingPdf(id):undefined;
    await mongoose.connection.transaction(async session=>{
      // Serializes concurrent workers against config changes and duplicate approvals.
      const current=await models.moderationConfigs.updateOne({_id:'policy',version},{$inc:{runs:1}},{session,timestamps:false});
      if(!current.matchedCount || !await models.docs.exists(unchanged).session(session)) throw Error('stale');
      if(vector) {
        if(auto && await models.vectors.exists({_id:{$ne:id},hash:vector.hash}).session(session)) throw Error('duplicate');
        await models.vectors.updateOne({_id:id},vector,{upsert:true,session});
      }
      const saved=await models.moderationJobs.updateOne(guard,{state:'done',auto,sampled,configVersion:version,
        result,priority:result.priority},{session});
      if(!saved.matchedCount) throw Error('expired');
      if(auto) await decidePost('AI',id,'approved','Tự duyệt theo cấu hình v'+version,session,inspection);
      else await models.moderationLog.create([{actor:'AI',target:id,kind:'screen',action:'review',note:result.reasons.join(' ').slice(0,500)}],{session});
    });
    if(inspection?.prepare) void prepareStudy(id).catch(()=>undefined);
  } catch {
    await models.moderationJobs.updateOne(guard,{state:'done',priority:1,configVersion:version,
      result:{priority:1,error:true,reasons:['Không thể hoàn tất kiểm tra tự động. Chuyển admin xác minh.']}});
  }
  return true;
}
export function startWorker() {
  const tick=async()=>{
    let busy=false;
    try {busy=await processNext();}
    catch {console.warn('Chưa xử lý được hàng đợi kiểm duyệt.');}
    setTimeout(tick,busy?500:10000).unref();
  };
  void tick();
}
