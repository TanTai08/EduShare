// Cấu hình kiểm duyệt AI, xem kết quả và yêu cầu quét lại tài liệu.
import { screeningMetrics } from './metrics.js';
import { adminScope } from '../admin/scope.js';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAdmin } from '../../middlewares/auth.js';
import { fail } from '../../middlewares/errors.js';
import { models } from '../../models.js';
import { objectId } from '../../validation.js';
import { config, enqueue, initial, settingsSchema } from './queue.js';

export const moderationRouter=Router();
moderationRouter.get('/admin/screening/metrics', async (req, res) => {
  await requireAdmin(req);
  res.json(await screeningMetrics(req.query));
});
moderationRouter.get('/admin/screening/config',async(req,res)=>{
  await requireAdmin(req);
  res.json({...await config(),initial,ready:!!process.env.GEMINI_API_KEY?.trim()});
});
moderationRouter.post('/admin/screening/config',async(req,res)=>{
  const actor=await requireAdmin(req);
  const {settings,version}=z.object({version:z.number().int().nonnegative(),settings:settingsSchema}).parse(req.body);
  await mongoose.connection.transaction(async session=>{
    const saved=await models.moderationConfigs.updateOne({_id:'policy',version},{$set:{settings},$inc:{version:1}},{session});
    if(!saved.matchedCount) fail(409,'Cấu hình đã thay đổi. Hãy tải lại.');
    await models.moderationLog.create([{actor:actor.id,target:'policy',action:'update',kind:'config',note:JSON.stringify({version:version+1,settings})}],{session});
  });
  res.json({ok:true});
});
// Scan only the pending rows visible to the admin.
moderationRouter.post('/admin/screening/batch',async(req,res)=>{
  const actor=await requireAdmin(req);
  const {ids}=z.object({ids:z.array(objectId).min(1).max(10)}).parse(req.body);
  if((await config()).settings.mode==='off') fail(409,'Hãy bật quét AI trong Cấu hình AI.');
  const queued=await mongoose.connection.transaction(async session=>{
    const docs=await models.docs.find({_id:{$in:ids},status:'pending'}).select('updatedAt').session(session);
    let count=0;
    for(const doc of docs){
      if(await models.moderationJobs.exists({_id:doc.id}).session(session)) continue;
      await enqueue(doc,session);
      await models.moderationLog.create([{actor:actor.id,kind:'screen',action:'batch',target:doc.id}],{session});
      count++;
    }
    return count;
  });
  res.json({queued});
});

moderationRouter.post('/admin/screening/:id/retry',async(req,res)=>{
  const user=await requireAdmin(req);
  const id=objectId.parse(req.params.id);
  await mongoose.connection.transaction(async session=>{
    const doc=await models.docs.findOne({_id:id,status:'pending'}).session(session)||fail(409,'Bài đã xử lý.');
    if(await models.moderationJobs.exists({_id:id,state:{$in:['running','queued']}}).session(session)) fail(409,'Bài đã nằm trong hàng đợi.');
    await enqueue(doc,session);
    await models.moderationLog.create([{actor:user.id,kind:'screen',action:'retry',target:id}],{session});
  });
  res.json({ok:true});
});

moderationRouter.get('/admin/screening',async(req,res)=>{
  await requireAdmin(req);
  const {page,filter,q}=z.object({page:z.coerce.number().int().min(1).max(100000).default(1),
    filter:z.enum(['pending','recommended','high','auto','history','sample']).default('pending'),q:z.string().trim().max(130).default('')}).parse(req.query);
  const regex=new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'iu');
  const owners=q?(await models.users.distinct('_id',{name:regex})).map(String):[];
  const where=filter==='auto'?{'job.auto':true}:filter==='history'?{status:{$ne:'pending'}}:
    {status:'pending',...filter==='recommended'?{'job.state':'done','job.priority':0,'job.sampled':false,'job.result.score':{$exists:true}}:filter==='high'?{'job.priority':{$gte:2}}:filter==='sample'?{'job.sampled':true}:{}};
  const scope=await adminScope(req.query);
  const [data]=await models.docs.aggregate([
    {$match:scope.posts},
    {$project:{title:1,type:1,category:1,pdfPageCount:1,owner:1,status:1,updatedAt:1,submittedAt:1,id:{$toString:'$_id'}}},
    {$lookup:{from:models.moderationJobs.collection.name,localField:'id',foreignField:'_id',as:'job'}},
    {$set:{job:{$first:'$job'}}},{$unset:'job.token'},
    // Older reviews could be promoted beyond their band. Keep existing warnings,
    // but display them in the same band as the detail screen.
    {$set:{job:{$cond:[{$and:[{$eq:['$status','pending']},{$isNumber:'$job.result.score'}]},
      {$mergeObjects:['$job',{priority:{$switch:{branches:[
        {case:{$gte:['$job.result.score',80]},then:3},
        {case:{$gte:['$job.result.score',50]},then:2},
        {case:{$or:[{$gte:['$job.result.score',20]},{$gt:['$job.priority',0]}]},then:1}
      ],default:0}}}]},'$job']}}},
    {$facet:{
      counts:[{$group:{_id:null,total:{$sum:1},auto:{$sum:{$cond:['$job.auto',1,0]}},
        pending:{$sum:{$cond:[{$eq:['$status','pending']},1,0]}},
        high:{$sum:{$cond:[{$and:[{$eq:['$status','pending']},{$gte:['$job.priority',2]}]},1,0]}}}}],
      total:[{$match:{...where,...q?{$or:[{title:regex},{owner:{$in:owners}}]}:{}}},{$count:"n"}],
      list:[{$match:{...where,...q?{$or:[{title:regex},{owner:{$in:owners}}]}:{}}},
        {$sort:filter==='history'||filter==='auto'?{updatedAt:-1,_id:-1}:{'job.priority':-1,submittedAt:1,_id:1}},
        {$skip:(page-1)*10},{$limit:10}]
    }}
  ]);
  const {list:rows,total}=data;
  const members=await models.users.find({_id:{$in:rows.map((d:{owner:string})=>d.owner).filter(mongoose.isObjectIdOrHexString)}}).select('name');
  // Fetch thumbnails only after pagination so base64 covers never fill the aggregation facet.
  const covers=await models.docs.find({_id:{$in:rows.map((r:{id:string})=>r.id)}}).select('cover +pdfThumbnail');
  for(const row of rows) {
    row.name=members.find(m=>m.id===row.owner)?.name;
    const doc=covers.find(d=>d.id===row.id);
    row.cover=doc?.pdfThumbnail?.length ? 'data:image/png;base64,'+doc.pdfThumbnail.toString('base64') : doc?.cover;
  }
  res.json({counts:data.counts[0]||{total:0,auto:0,pending:0,high:0},total:total[0]?.n||0,rows,mode:(await config()).settings.mode});
});
