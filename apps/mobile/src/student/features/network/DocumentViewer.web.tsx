export function DocumentViewer({ url, expanded }: { url: string; expanded: boolean }) {
  return <iframe loading="lazy" title="Trình đọc tài liệu" src={url} sandbox="allow-scripts" referrerPolicy="no-referrer"
    style={{ width: '100%', height: expanded ? '100%' : 610, flex: expanded ? 1 : undefined, border: '1px solid #DCE9E4', borderRadius: 12, background: '#EDF2F0' }} />;
}
