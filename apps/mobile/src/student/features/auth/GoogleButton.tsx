import { useState } from 'react';
import { digestStringAsync, CryptoDigestAlgorithm, getRandomBytesAsync } from 'expo-crypto';
import { endpoint, requestApi } from '../../../services/api';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import { GoogleMark, clientId, type GoogleProps } from './GoogleMark';

export function GoogleButton({ disabled, accept, report }: GoogleProps) {
  const [waiting, setWaiting] = useState(false);
  const [verifier, setVerifier] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  function close() {
    setVerifier(''); setCode(''); setError('');
  }
  async function claim() {
    if (waiting || code.length !== 6) return;
    setWaiting(true);
    setError('');
    try {
      const result = await requestApi<{idToken:string}>('/auth/google/mobile/claim', 'POST', {verifier, code});
      close();
      accept(result.idToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xác nhận được mã.');
    } finally { setWaiting(false); }
  }
  async function start() {
    const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
    if (Constants.executionEnvironment === 'storeClient' || process.env.EXPO_PUBLIC_GOOGLE_MODE !== 'native') {
      if (!endpoint.startsWith('https://')) return report('Google trên điện thoại cần địa chỉ API HTTPS. Bạn vẫn có thể đăng nhập bằng email.');
      setWaiting(true);
      report('');
      try {
        const bytes = await getRandomBytesAsync(32);
        const secret = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        const challenge = await digestStringAsync(CryptoDigestAlgorithm.SHA256, secret);
        setVerifier(secret);
        await Linking.openURL(endpoint + '/auth/google/mobile#' + challenge);
      } catch {
        close();
        report('Không mở được trình duyệt. Hãy thử lại.');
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
  return <>
    <GoogleMark press={() => void start()} disabled={disabled || waiting} />
    <Modal visible={!!verifier} transparent animationType="fade" onRequestClose={() => { if (!waiting) close(); }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{flex:1, justifyContent:'center', alignItems:'center', backgroundColor:'#082F2399', padding:18}}>
        <View style={{width:'100%', maxWidth:400, padding:20, borderRadius:18, backgroundColor:'white', gap:14}}>
          <Text accessibilityRole="header" style={{fontSize:21, fontWeight:'700', color:'#103E30'}}>Hoàn tất với Google</Text>
          <Text style={{color:'#416458'}}>Nhập 6 chữ số vừa hiển thị trong trình duyệt trên điện thoại này. Mã có hiệu lực trong 5 phút.</Text>
          <TextInput accessibilityLabel="Mã ghép nối" placeholder="000000" keyboardType="number-pad"
            value={code} editable={!waiting} maxLength={6} onChangeText={v => setCode(v.replace(/[^0-9]/g,''))}
            style={{fontSize:24, textAlign:'center', letterSpacing:5, color:'#103E30', borderWidth:1, borderColor:'#B5CFC2', borderRadius:12, minHeight:52}}/>
          {!!error && <Text accessibilityRole="alert" style={{color:'#AA3322'}}>{error}</Text>}
          <Pressable accessibilityRole="button" disabled={waiting || code.length !== 6} onPress={claim}
            style={{backgroundColor:'#157853', borderRadius:12, opacity:waiting || code.length !== 6 ? 0.5 : 1, padding:14}}>
            <Text style={{color:'white', textAlign:'center', fontWeight:'700'}}>{waiting ? 'Đang xác nhận…' : 'Tiếp tục'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={waiting} onPress={close} style={{padding:12}}>
            <Text style={{textAlign:'center', color:'#157853'}}>Hủy</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </>;
}
