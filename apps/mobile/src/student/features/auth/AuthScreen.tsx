import { useState, type ComponentProps } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { EducationFields, type EducationDraft } from '../academic/EducationFields';
import { PanelGradient } from '../../ui';
import { styles } from '../../styles';

type Glyph = ComponentProps<typeof Ionicons>['name'];
const features: { icon: Glyph; title: string }[] = [
  { icon: 'document-text-outline', title: 'Tài liệu miễn phí & AI ôn thi' },
  { icon: 'repeat-outline', title: 'Mua sách hoặc đổi bằng EduPoints' },
  { icon: 'chatbubbles-outline', title: 'Cộng đồng hỏi đáp & chat giao dịch' },
];

export function AuthScreen({ page, desktop, open, leaveAuth, step, nextStep, name, setName, email, setEmail, password, setPassword,
  confirmation, setConfirmation, education, setEducation, notice, busy, authenticate }: {
  page: 'welcome' | 'login' | 'register'; desktop: boolean; open: (page: 'welcome' | 'login' | 'register' | 'home') => void;
  leaveAuth: () => void; step: 1 | 2; nextStep: () => void;
  name: string; setName: (value: string) => void; email: string; setEmail: (value: string) => void;
  password: string; setPassword: (value: string) => void; confirmation: string; setConfirmation: (value: string) => void;
  education: EducationDraft; setEducation: (value: EducationDraft) => void;
  notice: string; busy: boolean; authenticate: () => void;
}) {
  const [basicError, setBasicError] = useState('');
  const [educationReady, setEducationReady] = useState(false);
  const welcome = page === 'welcome';
  const register = page === 'register';
  const academic = register && step === 2;

  function advance() {
    const message = !name.trim() ? 'Vui lòng nhập họ và tên.' :
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'Vui lòng nhập email hợp lệ.' :
      password.length < 8 ? 'Mật khẩu cần có ít nhất 8 ký tự.' :
      password !== confirmation ? 'Mật khẩu xác nhận chưa khớp.' : '';
    setBasicError(message);
    if (message) return;
    Keyboard.dismiss();
    setEducationReady(false);
    nextStep();
  }

  function submit() {
    Keyboard.dismiss();
    authenticate();
  }

  if (welcome) return <SafeAreaView style={auth.welcomeShell}>
    <PanelGradient from="#0F3D2E" to="#1B664D" />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={auth.welcomeContent}>
      <View style={auth.welcomeCenter}>
        <View style={auth.logo}><Ionicons name="book-outline" size={39} color="#F4AC35" /></View>
        <Text accessibilityRole="header" style={auth.brand}>EduShare</Text>
        <Text style={auth.welcomeCaption}>Học liệu toàn quốc · Giao dịch nội vùng</Text>
        <View style={auth.features}>{features.map(item => <View key={item.title} style={auth.feature}>
          <Ionicons name={item.icon} color="#A7F3D0" size={16} />
          <Text style={auth.featureText}>{item.title}</Text>
        </View>)}</View>
      </View>
      <View style={auth.welcomeActions}>
        <AuthButton label="Bắt đầu ngay" onPress={() => open('register')} icon="arrow-forward" amber />
        <SwitchAuth prompt="Đã có tài khoản?" label="Đăng nhập" onPress={() => open('login')} inverse />
        <Pressable accessibilityRole="button" onPress={() => open('home')} style={auth.guest}>
          <Text style={auth.guestText}>Khám phá tài liệu</Text>
        </Pressable>
      </View>
    </ScrollView>
  </SafeAreaView>;

  return <SafeAreaView style={auth.shell}>
    <KeyboardAvoidingView style={auth.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView key={page + (register ? step : '')} keyboardShouldPersistTaps="handled" contentContainerStyle={[auth.scroll, desktop && auth.web, desktop && !register && {alignItems: 'center'}]}>
        {desktop && <View style={auth.webArt}>
          <Image source={require('../../../../assets/library-hero.webp')} style={auth.webImage} resizeMode="cover" />
          <View style={auth.webCaption}>
            <Ionicons name="book-outline" color="#F4AC35" size={29} />
            <Text style={auth.webBrand}>Học liệu ngay trong tầm tay.</Text>
            <Text style={auth.welcomeCaption}>Học liệu toàn quốc · Giao dịch nội vùng</Text>
          </View>
        </View>}
        <View style={[auth.main, desktop && auth.webMain]}>
          <View style={auth.top}>
            <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" disabled={busy} onPress={leaveAuth} style={auth.back}>
              <Ionicons name="arrow-back" size={21} color="#0F3D2E" />
            </Pressable>
            {register ? <View style={auth.progress}>
              <View style={auth.progressBar}><View style={[auth.progressFill, academic && auth.progressComplete]} /></View>
              <Text style={auth.progressLabel}>{academic ? 'Bước 2/2 · Khu vực & Trường học' : 'Bước 1/2 · Thông tin cơ bản'}</Text>
            </View> : <View style={auth.brandPill}>
              <Ionicons name="book-outline" color="#1B7F5A" size={15} /><Text style={auth.brandPillText}>EduShare</Text>
            </View>}
            {!register && <View style={auth.backSpace} />}
          </View>
          <View style={[auth.content, !register && auth.loginContent, desktop && !register && auth.webLogin]}>
            <View style={auth.intro}>
              {desktop && !register && <Text style={{color: '#226448', fontSize: 11, fontWeight: '800', letterSpacing: 1.2}}>TÀI KHOẢN EDUSHARE</Text>}
              <Text accessibilityRole="header" style={auth.heading}>{academic ? 'Khu vực & Trường học' : register ? 'Tạo tài khoản mới' : 'Chào mừng trở lại'}</Text>
               {register && <Text style={auth.hint}>Bước {step}/2 · {academic ? 'Thông tin học tập' : 'Tài khoản'}</Text>}
              <Text style={auth.description}>{academic ? 'Chọn trường và ngành để tìm học liệu phù hợp tại khu vực của bạn.' :
                register ? 'Điền thông tin cá nhân để bắt đầu chia sẻ và trao đổi học liệu.' :
                  'Đăng nhập để truy cập kho học liệu toàn quốc và chợ sách nội vùng.'}</Text>
            </View>
            {academic ? <>
              <View style={auth.info}>
                <Ionicons name="bulb-outline" color="#A9650B" size={17} />
                <Text style={auth.infoText}>Có thể đổi khu vực, trường và ngành trong hồ sơ.</Text>
              </View>
              <EducationFields value={education} change={setEducation} onReadyChange={setEducationReady} />
            </> : <>
              {register && <AuthInput label="Họ và tên" placeholder="Nhập họ và tên" icon="person-outline" value={name} change={setName} maxLength={90} />}
              <AuthInput label="Email sinh viên" placeholder="Nhập địa chỉ email" icon="mail-outline" value={email} change={setEmail} email maxLength={254} />
              <AuthInput key={page + '-password'} label="Mật khẩu" placeholder="Nhập mật khẩu" icon="lock-closed-outline"
                value={password} change={setPassword} secret maxLength={128} submit={!register ? submit : undefined} />
              {register && <>
                <AuthInput label="Xác nhận mật khẩu" placeholder="Nhập lại mật khẩu" icon="lock-closed-outline"
                  value={confirmation} change={setConfirmation} secret maxLength={128} submit={advance} />
                <Text style={auth.hint}>Mật khẩu cần có ít nhất 8 ký tự.</Text>
              </>}
            </>}
            {!!(notice || (register && !academic && basicError)) &&
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>{notice || basicError}</Text>}
            {!register && <AuthButton label={busy ? 'Đang xử lý…' : 'Đăng nhập'} onPress={submit} disabled={busy} />}
            <View style={[auth.footer, desktop && !register && {marginTop: 6}]}>
              {academic && <AuthButton label={busy ? 'Đang xử lý…' : 'Hoàn tất & Khám phá'} onPress={submit} disabled={busy || !educationReady} />}
              {register && !academic && <AuthButton label="Tiếp tục" icon="arrow-forward" onPress={advance} disabled={busy} />}
              {!academic && <SwitchAuth prompt={register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}
                label={register ? 'Đăng nhập' : 'Đăng ký ngay'} onPress={() => {
                  setBasicError('');
                  open(register ? 'login' : 'register');
                }} disabled={busy} />}
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function AuthInput({ label, placeholder, icon, value, change, email, secret, maxLength, submit }: {
  label: string; placeholder: string; icon: Glyph; value: string; change: (value: string) => void;
  email?: boolean; secret?: boolean; maxLength: number; submit?: () => void;
}) {
  const [visible, setVisible] = useState(false);
  return <View style={auth.field}>
    <Ionicons name={icon} size={20} color="#1B7F5A" />
    <View style={auth.flex}>
      <Text style={auth.fieldLabel}>{email ? 'Email' : label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={change} placeholder={placeholder} placeholderTextColor="#637970"
        secureTextEntry={secret && !visible} keyboardType={email ? 'email-address' : 'default'}
        autoCapitalize={email || secret ? 'none' : 'words'} autoCorrect={false} maxLength={maxLength}
        returnKeyType={submit ? 'done' : 'next'} onSubmitEditing={submit} style={auth.input} />
    </View>
    {secret && <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ẩn ' + label.toLowerCase() : 'Hiện ' + label.toLowerCase()}
      onPress={() => setVisible(!visible)} style={auth.eye}>
      <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} color="#4F675D" size={19} />
    </Pressable>}
  </View>;
}

function AuthButton({ label, onPress, icon, amber, disabled }: {
  label: string; onPress: () => void; icon?: Glyph; amber?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={[auth.button, amber && auth.amber, disabled && auth.disabled]}>
    <Text style={[auth.buttonText, amber && auth.amberText]}>{label}</Text>
    {icon && <Ionicons name={icon} size={17} color={amber ? '#10241B' : '#fff'} />}
  </Pressable>;
}

function SwitchAuth({ prompt, label, onPress, inverse, disabled }: {
  prompt: string; label: string; onPress: () => void; inverse?: boolean; disabled?: boolean;
}) {
  return <View style={auth.authLink}>
    <Text style={inverse ? auth.welcomeCaption : auth.hint}>{prompt}</Text>
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} hitSlop={5}>
      <Text style={[auth.link, inverse && auth.inverseLink]}>{label}</Text>
    </Pressable>
  </View>;
}

const auth = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shell: { flex: 1, backgroundColor: '#EEF5F0' },
  welcomeShell: { flex: 1, backgroundColor: '#0F3D2E' },
  scroll: { flexGrow: 1, width: '100%', maxWidth: 540, alignSelf: 'center' },
  welcomeContent: { width: '100%', maxWidth: 470, alignSelf: 'center', flexGrow: 1, paddingHorizontal: 24, paddingBottom: 12 },
  welcomeCenter: { flexGrow: 1, paddingVertical: 32, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 88, height: 88, borderRadius: 24, backgroundColor: '#ffffff18', borderWidth: 1, borderColor: '#ffffff38', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  brand: { color: '#fff', fontSize: 36, fontWeight: '800', letterSpacing: -0.7 },
  welcomeCaption: { color: '#BCE9D4', fontSize: 13, textAlign: 'center', lineHeight: 20 },
  features: { width: '100%', marginTop: 25, gap: 9 },
  feature: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, padding: 10, borderRadius: 20, backgroundColor: '#ffffff18', borderWidth: 1, borderColor: '#ffffff32' },
  featureText: { color: '#fff', fontSize: 13, fontWeight: '600', flexShrink: 1 },
  welcomeActions: { gap: 13, paddingBottom: 7 },
  guest: { alignSelf: 'center', paddingVertical: 4 },
  guestText: { color: '#D7F4E5', fontSize: 12 },
  web: { maxWidth: 990, flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 16, padding: 22 },
  webArt: { width: '43%', borderRadius: 21, minHeight: 610, justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: '#0F3D2E' },
  webImage: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  webCaption: { backgroundColor: '#0f3d2ef2', alignItems: 'flex-start', padding: 23, gap: 8 },
  webBrand: { fontSize: 26, color: '#fff', fontWeight: '800' },
  main: { flexGrow: 1, minWidth: 0 },
  webMain: { flex: 1, backgroundColor: '#fff', boxShadow: '0 8px 28px rgba(15,61,46,0.08)', minHeight: 610, borderRadius: 21, borderWidth: 1, borderColor: '#D6E8DF', overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, paddingBottom: 15, paddingHorizontal: 18 },
  back: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D6E8DF', backgroundColor: '#fff' },
  backSpace: { width: 38 },
  brandPill: { marginHorizontal: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 5, backgroundColor: '#fff' },
  brandPillText: { color: '#0F3D2E', fontSize: 13, fontWeight: '700' },
  progress: { flex: 1, gap: 4 },
  progressBar: { height: 5, borderRadius: 4, overflow: 'hidden', backgroundColor: '#D5E5DC' },
  progressFill: { width: '50%', height: '100%', borderRadius: 4, backgroundColor: '#1B7F5A' },
  progressComplete: { width: '100%' },
  progressLabel: { color: '#1B7F5A', fontSize: 12, fontWeight: '700' },
  content: { flexGrow: 1, gap: 12, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, backgroundColor: '#F6FAF8' },
  webLogin: { backgroundColor: '#fff', paddingHorizontal: 38, paddingTop: 50, gap: 18 },
  loginContent: { paddingTop: 24, borderTopLeftRadius: 27, borderTopRightRadius: 27 },
  intro: { gap: 5, paddingBottom: 6 },
  heading: { color: '#10241B', fontSize: 26, lineHeight: 31, fontWeight: '800', letterSpacing: -0.3 },
  description: { color: '#516A60', fontSize: 14, lineHeight: 20 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#E7F3EC', borderWidth: 1, borderColor: '#D6E8DF', padding: 10, borderRadius: 12 },
  infoText: { color: '#2F5746', fontSize: 12, lineHeight: 17, flexShrink: 1 },
  field: { borderRadius: 15, borderWidth: 1, borderColor: '#D6E8DF', backgroundColor: '#fff', minHeight: 57, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingVertical: 7 },
  fieldLabel: { color: '#516A60', fontSize: 12, lineHeight: 17, fontWeight: '600' },
  input: { color: '#10241B', fontSize: 15, paddingVertical: 0, minHeight: 23 },
  eye: { minHeight: 33, minWidth: 30, alignItems: 'center', justifyContent: 'center' },
  hint: { color: '#516A60', fontSize: 12, lineHeight: 17 },
  footer: { marginTop: 'auto', paddingTop: 8, paddingBottom: 3, gap: 10 },
  button: { backgroundColor: '#1B7F5A', borderRadius: 13, paddingHorizontal: 14, minHeight: 49, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  amber: { backgroundColor: '#E59A24' },
  amberText: { color: '#10241B' },
  disabled: { opacity: 0.5 },
  authLink: { flexDirection: 'row', gap: 5, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' },
  link: { color: '#146B4B', fontSize: 13, fontWeight: '700' },
  inverseLink: { color: '#FDE68A' },
});
