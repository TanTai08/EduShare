import { useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { GoogleMark, clientId, type GoogleProps } from './GoogleMark';

export function GoogleButton({ disabled, accept, report }: GoogleProps) {
  const [waiting, setWaiting] = useState(false);
  async function start() {
    const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
    if (Constants.executionEnvironment === 'storeClient') {
      return report('Expo Go chưa hỗ trợ đăng nhập Google. Hãy dùng bản cài EduShare hoặc đăng nhập trên web.');
    }
    if (Platform.OS === 'ios' && !iosClientId) return report('Bản cài iOS chưa có Google Client ID cho iOS. Hãy dùng web hoặc mật khẩu EduShare.');
    setWaiting(true);
    report('');
    try {
      const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
      GoogleSignin.configure({ webClientId: clientId, iosClientId });
      if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const result = await GoogleSignin.signIn();
      if (result.type === 'cancelled') return;
      if (!result.data.idToken) throw new Error();
      accept(result.data.idToken);
    } catch {
      report('Không mở được tài khoản Google. Kiểm tra kết nối và cấu hình ứng dụng.');
    } finally { setWaiting(false); }
  }
  return <GoogleMark press={() => void start()} disabled={disabled || waiting} />;
}
