// Chặn bài đăng bản in trùng ảnh hoặc trùng tên và loại của cùng người đăng.
import type { ClientSession } from 'mongoose';
import { listingCategory, type ListingType } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';
import { models } from '../../models.js';
import { digest, normalize } from './scoring.js';

// Hash the submitted bytes before Cloudinary assigns a fresh URL to each upload.
export function coverFingerprint(cover?: string) {
  if (!cover || !/^data:/i.test(cover)) return undefined;
  return digest(Buffer.from(cover.slice(cover.indexOf(',') + 1), 'base64'));
}

export async function activeCopies(owner:string, except?:string, session?:ClientSession) {
  const rows=await models.docs.find({owner, status:{$in:['pending','approved']}, type:{$ne:'digital'},
    ...(except && {_id:{$ne:except}})}).select('title category type coverIllustration +coverHash +coverGrid').session(session??null);
  const sold=await models.deals.distinct('doc',{seller:owner,status:'completed'}).session(session??null);
  const done=new Set(sold);
  return rows.filter(row=>!done.has(row.id));
}
export async function ensureAvailable(owner:string,input:{title:string;category:string;type:string;coverHash?:string},except?:string,session?:ClientSession) {
  if (input.type==='digital') return;
  // Serialize concurrent submissions for this seller, including revisions.
  if (session) await models.users.updateOne({_id:owner},{$inc:{dealVersion:1}},{session});
  const rows=await activeCopies(owner,except,session);
  if (input.coverHash && rows.some(row=>!row.coverIllustration && row.coverHash===input.coverHash)) {
    fail(409,'Ảnh bìa này đã được dùng cho bài của bạn đang chờ duyệt hoặc chưa giao dịch xong. Nếu là bản khác, hãy chụp ảnh riêng.');
  }
  if (rows.some(row=>listingCategory(row.type as ListingType,row.category)===input.category &&
      normalize(row.title||'')===normalize(input.title))) {
    fail(409,'Bạn đã có bài cùng tên và loại đang chờ duyệt hoặc giao dịch. Hãy hoàn tất giao dịch trước khi đăng lại. Nếu khác phiên bản, ghi rõ phiên bản trong tên.');
  }
}
