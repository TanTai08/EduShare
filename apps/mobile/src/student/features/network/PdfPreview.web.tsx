export function PdfPreview({ url }: { url: string; image: string; page: number }) {
  return <iframe title="Trình đọc PDF" src={url} style={{ width: '100%', height: 460, border: '1px solid #d9e7df', borderRadius: 14 }} />;
}
