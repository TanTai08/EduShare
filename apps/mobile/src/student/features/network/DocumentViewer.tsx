import { WebView } from 'react-native-webview';

export function DocumentViewer({ url, expanded }: { url: string; expanded: boolean }) {
  return <WebView accessibilityLabel="Trình đọc tài liệu" source={{ uri: url }}
    onShouldStartLoadWithRequest={request => request.url === url}
    nestedScrollEnabled allowFileAccess={false} javaScriptCanOpenWindowsAutomatically={false} setSupportMultipleWindows={false}
    containerStyle={{ width: '100%', height: expanded ? undefined : 610, flex: expanded ? 1 : 0,
      borderRadius: expanded ? 0 : 12, overflow: 'hidden' }}
    style={{ backgroundColor: '#EDF2F0' }} />;
}
