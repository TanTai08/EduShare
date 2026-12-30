// Quản lý trạng thái tải dữ liệu, thực hiện thao tác và báo lỗi API.
import { useEffect, useState } from 'react';
import type { Api } from '../../../services/api';

export function useFeature<T>(api: Api, path: string) {
  const [version, refresh] = useState(0);
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    let active = true;
    void api<T>(path).then(data => {
      if (active) setState({ path, data });
    }).catch(error => {
      if (active) setState({ path, error: error instanceof Error ? error.message : 'Không thể tải dữ liệu.' });
    });
    return () => { active = false; };
  }, [api, path, version]);
  const current = state?.path === path ? state : undefined;
  function update(transform: (data: T) => T) {
    setState(prev => prev?.path === path && prev.data !== undefined ? { path, data: transform(prev.data) } : prev);
  }
  return { update, data: current?.data, error: current?.error, loading: !!path && !current, retry: () => { setState(undefined); refresh(count => count + 1); }, refresh: () => refresh(count => count + 1) };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await task(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Không thể thực hiện.'); }
    finally { setBusy(false); }
  }
  return { busy, error, run };
}
