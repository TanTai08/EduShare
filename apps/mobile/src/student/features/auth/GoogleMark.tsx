import { Pressable, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export type GoogleProps = { disabled: boolean; accept: (idToken: string) => void; report: (error: string) => void };
export const clientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
export const notConfigured = 'Chưa cấu hình đăng nhập Google. Bạn vẫn có thể dùng email và mật khẩu EduShare.';

export function GoogleMark({ disabled, press }: { disabled: boolean; press: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Tiếp tục với Google" disabled={disabled}
    onPress={press} style={({pressed}) => ({ minHeight: 46, borderWidth: 1, borderColor: '#C3CAC7', borderRadius: 12,
      backgroundColor: pressed ? '#EDF3F1' : '#fff', opacity: disabled ? 0.55 : 1,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 11 })}>
    <Svg width={19} height={19} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.09-1.92 3.27-4.75 3.27-8.1Z"/>
      <Path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06a6.62 6.62 0 0 1-6.17-4.56H2.14v2.84A11 11 0 0 0 12 23Z"/>
      <Path fill="#FBBC05" d="M5.83 14.07a6.6 6.6 0 0 1 0-4.14V7.09H2.14a11.02 11.02 0 0 0 0 9.82Z"/>
      <Path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.86 6.09l3.69 2.84A6.62 6.62 0 0 1 12 5.37Z"/>
    </Svg>
    <Text style={{fontSize:15,fontWeight:'600',color:'#222825'}}>Tiếp tục với Google</Text>
  </Pressable>;
}
