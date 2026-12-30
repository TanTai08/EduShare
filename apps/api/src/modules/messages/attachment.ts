// Kiểm tra và chuẩn bị tệp đính kèm tin nhắn.
import { imageSize } from 'image-size';
import { z } from 'zod';
import { chatAttachmentMaxBytes, type ChatAttachment } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';

const imageFormats: Record<string, { extension: string; mime: string }> = {
  jpg: { extension: '.jpg', mime: 'image/jpeg' },
  png: { extension: '.png', mime: 'image/png' },
  webp: { extension: '.webp', mime: 'image/webp' },
  gif: { extension: '.gif', mime: 'image/gif' },
};

export const chatUpload = z.object({
  kind: z.enum(['image', 'file']),
  name: z.string().trim().min(1).max(180).refine(name => !/[\\/\x00-\x1f\x7f]/.test(name) && name !== '.' && name !== '..',
    'Tên tệp không hợp lệ.'),
  base64: z.string().min(4).max(Math.ceil(chatAttachmentMaxBytes / 3) * 4, 'Tệp chat vượt quá 5 MB.')
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Tệp đính kèm không hợp lệ.'),
});

export function prepareChatAttachment(input: z.infer<typeof chatUpload>) {
  const bytes = Buffer.from(input.base64, 'base64');
  if (bytes.length > chatAttachmentMaxBytes) return fail(413, 'Tệp chat vượt quá 5 MB.');
  if (!bytes.length || bytes.toString('base64') !== input.base64) return fail(422, 'Tệp đính kèm không hợp lệ.');
  const attachment: ChatAttachment = { name: input.name, kind: input.kind, size: bytes.length, mime: 'application/octet-stream' };
  if (input.kind === 'image') {
    let details: ReturnType<typeof imageSize>;
    try {
      details = imageSize(bytes);
    } catch {
      return fail(422, 'Không đọc được ảnh. Hãy dùng JPG, PNG, WebP hoặc GIF.');
    }
    const format = details.type && imageFormats[details.type];
    if (!format || !details.width || !details.height || details.width * details.height > 40_000_000) {
      return fail(422, 'Ảnh phải là JPG, PNG, WebP hoặc GIF và tối đa 40 megapixel.');
    }
    const baseName = input.name.replace(/\.[^.]+$/, '').slice(0, 174) || 'anh-chat';
    attachment.name = baseName + format.extension;
    attachment.mime = format.mime;
  }
  return { attachment, attachmentBytes: bytes };
}
