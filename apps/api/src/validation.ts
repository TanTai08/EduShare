// Định nghĩa quy tắc kiểm tra mã định danh, văn bản và ảnh dùng chung.
import { Types } from 'mongoose';
import { z } from 'zod';

export const objectId = z.string().refine(Types.ObjectId.isValid, 'ID không hợp lệ');
export const text = (max: number) => z.string().trim().min(1).max(max);
export const image = z.string().max(4_000_000).regex(/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i);
