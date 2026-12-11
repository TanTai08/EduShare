export function DocumentViewer({ url }: { url: string }) {
  return <iframe loading="lazy" title="Trình đọc tài liệu" src={url} sandbox="allow-scripts" referrerPolicy="no-referrer"
    style={{ display: 'block', width: '100%', minHeight: 0, flex: 1, border: 0, background: '#EDF2F0' }} />;
}
