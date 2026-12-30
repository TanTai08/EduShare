// Gửi yêu cầu HTTP đến API và xử lý phản hồi, lỗi kết nối.
import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';
import { resolveApiEndpoint } from './apiEndpoint';

export const endpoint = resolveApiEndpoint({
  configured: process.env.EXPO_PUBLIC_API_URL,
  platform: Platform.OS,
  development: __DEV__,
  metroAddresses: __DEV__ && Platform.OS !== 'web'
    ? [Constants.expoConfig?.hostUri, Constants.expoGoConfig?.debuggerHost, NativeModules.SourceCode?.scriptURL] : [],
});

export type Api = <T>(path: string, method?: string, data?: unknown, token?: string) => Promise<T>;

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

const connectionTimeoutMs = 12_000;

function connectionError(reason: string) {
  if (!endpoint) return new Error('Chưa cấu hình API. Đặt EXPO_PUBLIC_API_URL thành URL HTTPS của EduShare khi dùng 4G hoặc Expo Tunnel.');
  try {
    const { origin, pathname } = new URL(endpoint, typeof location === 'undefined' ? undefined : location.origin);
    const lanHint = __DEV__ && Platform.OS !== 'web' && origin.startsWith('http:')
      ? ' Kiểm tra máy tính đang chạy API, cùng Wi-Fi và điện thoại mở được ' + origin + pathname.replace(/\/+$/, '') + '/health.' : '';
    return new Error(reason + ' Địa chỉ API: ' + origin + '.' + lanHint);
  } catch {
    return new Error(reason + ' Kiểm tra EXPO_PUBLIC_API_URL trong apps/mobile/.env.');
  }
}

export const requestApi: Api = async <T>(path: string, method = 'GET', data?: unknown, token?: string): Promise<T> => {
  if (!endpoint) throw connectionError('Chưa cấu hình API.');
  const authenticate = path.startsWith('/auth/') && path !== '/auth/logout';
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
