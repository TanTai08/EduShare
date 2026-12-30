// Mở trình đọc tài liệu trên thiết bị di động.
import { palette } from '../../palette';
import { WebView } from 'react-native-webview';

export function DocumentViewer({ url, onPage }: { url: string; onPage: (value: unknown) => void }) {
  return <WebView accessibilityLabel="Trình đọc tài liệu" source={{ uri: url }}
    onMessage={event => onPage(event.nativeEvent.data)}
    onShouldStartLoadWithRequest={request => request.url === url}
    nestedScrollEnabled allowFileAccess={false} javaScriptCanOpenWindowsAutomatically={false} setSupportMultipleWindows={false}
    containerStyle={{ flex: 1, minHeight: 0, backgroundColor: palette.tint }}
    style={{ backgroundColor: palette.tint }} />;
}
