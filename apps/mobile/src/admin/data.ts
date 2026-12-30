// Tải và làm mới dữ liệu dùng chung cho các màn hình quản trị.
import { useEffect, useState } from 'react';
import type { Api } from './models';
import type { Resource } from './screenParts';

export function useData<T>(api: Api, path: string, version: number, pollWhile?: (data: T) => boolean): Resource<T> {
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  const key = path + '\n' + version;
  useEffect(() => {
    if (!path) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fetchData = () => {
      void api<T>(path).then(data => {
        if (!active) return;
        setResult({ key, data });
        if (pollWhile?.(data)) timer = setTimeout(fetchData, 5000);
      })
      .catch(error => { if (active) setResult({ key, error: error instanceof Error && error.message.includes('Địa chỉ API:') ? 'Không thể kết nối đến EduShare. Vui lòng kiểm tra mạng và thử lại.' : error instanceof Error ? error.message : 'Không tải được dữ liệu.' }); });
    };
    fetchData();
    return () => { active = false; clearTimeout(timer); };
  }, [api, path, key, pollWhile]);
  return result?.key === key ? result : {};
}
export function useDebounced(value: string) {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setCurrent(value.trim()), 275);
    return () => clearTimeout(timer);
  }, [value]);
  return current;
}
