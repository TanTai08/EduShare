// Gửi văn bản hoặc hình ảnh đến Gemini và xử lý phản hồi của mô hình.
import { fail } from '../../middlewares/errors.js';

const defaultModel = 'gemini-3.5-flash-lite';

async function rejectGemini(response: Response): Promise<never> {
  const body = await response.json().catch(() => undefined) as {
    error?: { status?: string; message?: string; details?: { reason?: string }[] };
  } | undefined;
  const error = body?.error;
  const message = typeof error?.message === 'string' ? error.message : '';
  const invalidKey = (Array.isArray(error?.details) &&
    error.details.some(detail => detail?.reason === 'API_KEY_INVALID' || detail?.reason === 'API_KEY_EXPIRED')) ||
    /api key (?:not valid|expired|was reported as leaked)/i.test(message);
  if (response.status === 401 || invalidKey) {
    return fail(502, 'Khóa Gemini không hợp lệ, đã hết hạn hoặc bị thu hồi. Hãy kiểm tra GEMINI_API_KEY trong apps/api/.env.');
  }
  if (response.status === 403) return fail(502, 'Khóa Gemini chưa có quyền truy cập API. Hãy kiểm tra project và giới hạn của khóa trong Google AI Studio.');
  if (response.status === 404) return fail(502, 'Model Gemini không khả dụng cho project này. Hãy kiểm tra GEMINI_MODEL trong apps/api/.env.');
  if (response.status === 429) return fail(429, 'Gemini đã hết hạn mức hoặc nhận quá nhiều yêu cầu. Hãy kiểm tra quota của project rồi thử lại.');
  if (error?.status === 'FAILED_PRECONDITION') {
    return fail(502, 'Project Gemini chưa đáp ứng điều kiện truy cập. Hãy kiểm tra khu vực hỗ trợ và cấu hình thanh toán.');
  }
  if (response.status === 400) return fail(502, 'Gemini từ chối yêu cầu. Hãy thử ảnh JPG hoặc PNG khác và kiểm tra model đang dùng.');
  return fail(502, `Dịch vụ Gemini đang gặp lỗi (HTTP ${response.status}). Hãy thử quét lại sau.`);
}

export async function gemini(prompt: string, data: object, image?: { mimeType: string; data: string }, options?: { retryTransient: boolean }) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return undefined;
  const configured = process.env.GEMINI_MODEL?.trim().replace(/^models\//, '');
  const model = encodeURIComponent(configured || defaultModel);
  const request = () => fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: prompt }] },
      contents: [{ parts: [{ text: JSON.stringify(data) },
        ...(image ? [{ inlineData: image }] : [])] }],
      generationConfig: { responseMimeType: 'application/json' } }),
    signal: AbortSignal.timeout(25000),
  }).catch((error: unknown) => fail(502, error instanceof Error && error.name === 'TimeoutError'
    ? 'Gemini phản hồi quá thời gian chờ. Hãy thử quét lại.'
    : 'API EduShare không kết nối được đến Gemini. Hãy kiểm tra mạng trên máy đang chạy API.'));
  let response = await request();
  if (options?.retryTransient && [500, 502, 503, 504].includes(response.status)) {
    const retryAfter = response.headers.get('retry-after');
    const delay = retryAfter === null ? 1000 : /^\d+$/.test(retryAfter)
      ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
    // Leave long backoffs to the admin rather than holding up the moderation queue.
    if (Number.isFinite(delay) && delay <= 5000) {
      await response.body?.cancel().catch(() => {});
      await new Promise(resolve => setTimeout(resolve, Math.max(1000, delay)));
      response = await request();
    }
  }
  if (!response.ok) return rejectGemini(response);
  try {
    const result = await response.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
    return JSON.parse(result.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('') ?? '') as unknown;
  } catch {
    return fail(502, 'Gemini trả về nội dung chưa dùng được.');
  }
}
