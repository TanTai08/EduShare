// Tải và cập nhật tài liệu trong thư viện cá nhân.
import { useEffect, useRef, useState } from 'react';
import type { Api } from '../../../services/api';
import { emptyLibrary, type LibraryData, type Page } from '../../models';

export function useLibrary(api: Api, token: string, page: Page, setNotice: (text: string) => void) {
  const libraryDirty = useRef(false);
  const [library, setLibrary] = useState(emptyLibrary);
  const [libraryFilter, setLibraryFilter] = useState('');
  const [libraryQuery, setLibraryQuery] = useState('');

  function resetLibrary() {
    libraryDirty.current = false;
    setLibrary(emptyLibrary);
    setLibraryFilter('');
    setLibraryQuery('');
  }

  async function loadLibrary(session: string) {
    const data = await api<LibraryData>('/documents/library', 'GET', undefined, session);
    libraryDirty.current = false;
    setLibrary(data);
  }

  function updateSaved(id: string, saved: boolean, ids: string[]) {
    libraryDirty.current = true;
    if (page === 'saved') setLibrary(current => ({
      ...current, saved: ids,
      rows: saved || current.acquired.includes(id) || current.recent.includes(id)
        ? current.rows : current.rows.filter(row => row.id !== id),
    }));
  }

  useEffect(() => {
    if (!token || page !== 'saved' || !libraryDirty.current) return;
    let alive = true;
    void api<LibraryData>('/documents/library').then(data => {
      if (!alive) return;
      libraryDirty.current = false;
      setLibrary(data);
    }).catch(error => { if (alive) setNotice(error instanceof Error ? error.message : 'Chưa tải được thư viện.'); });
    return () => { alive = false; };
  }, [token, page, api, setNotice]);
  return { library, libraryFilter, setLibraryFilter, libraryQuery, setLibraryQuery,
    resetLibrary, loadLibrary, updateSaved, invalidateLibrary: () => { libraryDirty.current = true; } };
}
