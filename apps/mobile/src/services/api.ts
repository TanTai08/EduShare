import { Platform } from 'react-native';

export const endpoint = process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000');

export type Api = <T>(path: string, method?: string, data?: unknown, token?: string) => Promise<T>;

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

const connectionTimeoutMs = 12_000;

function connectionError(reason: string) {
  try {
    const { origin } = new URL(endpoint);
    return new Error(reason + ' Địa chỉ API: ' + origin + '.');
  } catch {
    return new Error(reason + ' Kiểm tra EXPO_PUBLIC_API_URL trong apps/mobile/.env.');
  }
}

export const requestApi: Api = async <T>(path: string, method = 'GET', data?: unknown, token?: string): Promise<T> => {
  const authenticate = path === '/auth/login' || path === '/auth/register';
  const catalog = path.startsWith('/schools?') || path.startsWith('/schools/');
  const controller = authenticate || catalog ? new AbortController() : undefined;
  const timeout = controller ? setTimeout(() => controller.abort(), connectionTimeoutMs) : undefined;
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(endpoint + path, {
      method,
      signal: controller?.signal,
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(data !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    if (response.status === 204) return undefined as T;
    body = await response.json().catch(() => undefined);
  } catch {
    throw connectionError(controller?.signal.aborted ? 'Máy chủ phản hồi quá lâu.' : 'Không thể kết nối máy chủ.');
  } finally {
    clearTimeout(timeout);
  }

  if (controller?.signal.aborted) throw connectionError('Máy chủ phản hồi quá lâu.');
  if (!response.ok) {
    const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
      ? body.error : 'Máy chủ chưa xử lý được yêu cầu.';
    throw new ApiError(response.status, message);
  }
  if (body === undefined) throw new Error('Máy chủ trả dữ liệu không hợp lệ.');
  return body as T;
};
