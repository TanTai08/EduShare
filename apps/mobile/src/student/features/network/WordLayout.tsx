import { WebView } from 'react-native-webview';

export function WordLayout({ url, expanded }: { url: string; expanded: boolean }) {
  return <WebView accessibilityLabel="Bố cục gốc của tài liệu Word" source={{ uri: url }}
    onShouldStartLoadWithRequest={request => request.url === url}
    allowFileAccess={false} javaScriptCanOpenWindowsAutomatically={false} setSupportMultipleWindows={false}
    style={{ width: '100%', height: expanded ? undefined : 610, flex: expanded ? 1 : 0, backgroundColor: '#EDF2F0' }} />;
}
