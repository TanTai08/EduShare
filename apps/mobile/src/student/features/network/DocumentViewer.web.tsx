// Mở trình đọc tài liệu trên trình duyệt web.
import { palette } from '../../palette';
import { useEffect, useRef } from 'react';

export function DocumentViewer({ url, onPage }: { url: string; onPage: (value: unknown) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const read = (event: MessageEvent) => {
      if (event.source && event.source === frame.current?.contentWindow) onPage(event.data);
    };
    window.addEventListener('message', read);
    return () => window.removeEventListener('message', read);
  }, [onPage]);
  return <iframe ref={frame} loading="lazy" title="Trình đọc tài liệu" src={url} sandbox="allow-scripts" referrerPolicy="no-referrer"
    style={{ display: 'block', width: '100%', minHeight: 0, flex: 1, border: 0, background: palette.tint }} />;
}
