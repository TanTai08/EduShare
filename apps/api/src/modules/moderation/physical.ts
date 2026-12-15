import type { ClientSession } from 'mongoose';
import { listingCategory, type ListingType } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';
import { models } from '../../models.js';
import { normalize } from './scoring.js';

export async function activeCopies(owner:string, except?:string, session?:ClientSession) {
  const rows=await models.docs.find({owner, status:{$in:['pending','approved']}, type:{$ne:'digital'},
    ...(except && {_id:{$ne:except}})}).select('title category type').session(session??null);
  const sold=await models.deals.distinct('doc',{seller:owner,status:'completed'}).session(session??null);
  const done=new Set(sold);
  return rows.filter(row=>!done.has(row.id));
}
export async function ensureAvailable(owner:string,input:{title:string;category:string;type:string},except?:string,session?:ClientSession) {
  if (input.type==='digital') return;
  // Serialize concurrent submissions for this seller, including revisions.
  if (session) await models.users.updateOne({_id:owner},{$inc:{dealVersion:1}},{session});
  const rows=await activeCopies(owner,except,session);
  if (rows.some(row=>listingCategory(row.type as ListingType,row.category)===input.category &&
      normalize(row.title||'')===normalize(input.title))) {
    fail(409,'Bạn đã có bài cùng tên và loại đang chờ duyệt hoặc giao dịch. Hãy hoàn tất giao dịch trước khi đăng lại. Nếu khác phiên bản, ghi rõ phiên bản trong tên.');
  }
}
