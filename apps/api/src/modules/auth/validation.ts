// Kiểm tra dữ liệu đầu vào cho các thao tác xác thực tài khoản.
import { z } from 'zod';

export const credentials = z.object({ email: z.string().trim().email('Vui lòng nhập email hợp lệ.').max(254).transform(v => v.toLowerCase()), password: z.string().min(8, 'Mật khẩu cần có ít nhất 8 ký tự.').max(128) });
