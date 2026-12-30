// Lập chỉ mục PDF đã duyệt để phát hiện nội dung trùng lặp.
import mongoose from 'mongoose';
import { connectDatabase } from './database.js';
import { models } from '../models.js';
import { parsePdf } from '../modules/moderation/analysis.js';
import { digest } from '../modules/moderation/scoring.js';
import { pdfBytes } from '../modules/media/storage.js';

if (!process.env.MONGODB_URI) throw Error('Thiếu MONGODB_URI');
await connectDatabase(process.env.MONGODB_URI);
let indexed=0,failed=0;
try {
  for await (const doc of models.docs.find({type:'digital',status:'approved',fileUrl:null,
    fileFormat:{$nin:['doc','docx']}}).select('+pdf +storedPdfUrl').cursor({batchSize:1})) {
    if(await models.vectors.exists({_id:doc.id})) continue;
    try {
      const bytes=await pdfBytes(doc);
      const {terms}=await parsePdf(bytes);
      await models.vectors.updateOne({_id:doc.id},{$setOnInsert:{hash:digest(bytes),terms,revision:doc.updatedAt}},{upsert:true});
      indexed++;
    } catch {failed++; console.warn('Không lập được chỉ mục',doc.id);}
  }
  console.log({indexed,failed});
  if(failed) process.exitCode=1;
} finally {await mongoose.disconnect();}
