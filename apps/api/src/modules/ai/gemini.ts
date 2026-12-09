import { fail } from '../../middlewares/errors.js';

export async function gemini(prompt: string, data: object, image?: string) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return undefined;
  const model = encodeURIComponent(process.env.GEMINI_MODEL || 'gemini-2.5-flash');
  const parts: object[] = [{ text: JSON.stringify(data) }];
  const encoded = image?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
  if (encoded) parts.push({ inlineData: { mimeType: encoded[1], data: encoded[2] } });
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: prompt }] },
      contents: [{ parts }], generationConfig: { responseMimeType: 'application/json' } }),
    signal: AbortSignal.timeout(25000),
  }).catch(() => undefined);
  if (!response?.ok) return fail(502, 'Gemini chưa phản hồi. Hãy thử lại sau.');
  const result = await response.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  try {
    return JSON.parse(result.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('') ?? '') as unknown;
  } catch {
    return fail(502, 'Gemini trả về nội dung chưa dùng được.');
  }
}
