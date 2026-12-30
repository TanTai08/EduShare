// Quản lý hàng đợi kiểm duyệt và phiên bản bài cần phân tích.
import type { ClientSession } from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { defaults } from './scoring.js';

const percent=z.number().int().min(0).max(100);
export const settingsSchema=z.object({
  mode:z.enum(['off','manual','auto']),
  maxAuto:z.literal(19), high:z.literal(50), hold:z.literal(80), similar:percent, verySimilar:percent, sample:z.literal(0),
  weights:z.object({ content:percent, duplicate:percent, fraud:percent, quality:percent, history:percent, mismatch:percent }),
}).strict().refine(v=>v.maxAuto<v.high && v.high<v.hold && v.similar<v.verySimilar &&
  Object.values(v.weights).reduce((s,x)=>s+x,0)===100 && v.weights.fraud<100,
  'Kiểm tra thứ tự các ngưỡng và tổng trọng số 100%.');
export type Config=z.infer<typeof settingsSchema>;
export const initial:Config={mode:'manual',maxAuto:19,high:50,hold:80,similar:75,verySimilar:90,sample:0,weights:defaults};
export async function config() {
  const row=await models.moderationConfigs.findOneAndUpdate({_id:'policy'},{$setOnInsert:{settings:initial,version:0}},{upsert:true,new:true});
  return {version:row.version,settings:settingsSchema.parse({...row.settings,mode:row.settings.mode==='shadow'?'manual':row.settings.mode,maxAuto:19,high:50,hold:80,sample:0})};
}

export async function enqueue(doc:InstanceType<typeof models.docs>,session:ClientSession, reviewOnly=false) {
  await models.moderationJobs.updateOne({_id:doc.id},{$set:{state:'queued',reviewOnly,revision:doc.updatedAt,auto:false,priority:0,sampled:false},
    $unset:{token:1,result:1,lease:1,configVersion:1}},{upsert:true,session});
  await models.vectors.deleteOne({_id:doc.id},{session});
}
