import { useState } from 'react';
import { digestStringAsync, CryptoDigestAlgorithm, getRandomBytesAsync } from 'expo-crypto';
import { openAuthSessionAsync } from 'expo-web-browser';
import { googleReturn, readGoogleReturn } from '../../../../../../packages/contracts/google-return';
import { endpoint } from '../../../services/api';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { GoogleMark, clientId, type GoogleProps } from './GoogleMark';

export function GoogleButton({ disabled, accept, report }: GoogleProps) {
  const [waiting, setWaiting] = useState(false);
  async function start() {
    const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
    if (Constants.executionEnvironment === 'storeClient' && Platform.OS === 'android') {
      return report('Expo Go trên Android không mở được liên kết EduShare. Hãy dùng bản cài EduShare, Google trên web hoặc đăng nhập bằng email.');
    }
    if (Constants.executionEnvironment === 'storeClient' || process.env.EXPO_PUBLIC_GOOGLE_MODE !== 'native') {
      if (!endpoint.startsWith('https://')) return report('Google trên điện thoại cần địa chỉ API HTTPS. Bạn vẫn có thể đăng nhập bằng email.');
      setWaiting(true);
      report('');
      try {
        const bytes = await getRandomBytesAsync(32);
        const secret = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        const challenge = await digestStringAsync(CryptoDigestAlgorithm.SHA256, secret);
        const result = await openAuthSessionAsync(endpoint + '/auth/google/mobile#' + challenge, googleReturn);
        if (result.type !== 'success') return;
        const grant = readGoogleReturn(result.url, challenge);
        if (!grant) return report('Phiên Google không khớp. Hãy thử lại.');
        accept('mobile:' + secret + ':' + grant);
      } catch {
        report('Không thể hoàn tất đăng nhập Google. Hãy thử lại.');
      } finally { setWaiting(false); }
      return;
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
