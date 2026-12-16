import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Modal, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GoogleButton } from './GoogleButton';
import type { GoogleInput } from '../../../context/AuthContext';
import { EducationFields, emptyEducation, type EducationDraft } from '../academic/EducationFields';
import { requestApi } from '../../../services/api';
import { PanelGradient } from '../../ui';
import { styles } from '../../styles';

type Glyph = ComponentProps<typeof Ionicons>['name'];
const features: { icon: Glyph; title: string }[] = [
  { icon: 'document-text-outline', title: 'Tài liệu miễn phí & AI ôn thi' },
  { icon: 'repeat-outline', title: 'Mua sách hoặc đổi bằng EduPoints' },
  { icon: 'chatbubbles-outline', title: 'Cộng đồng hỏi đáp & chat giao dịch' },
];

export function AuthScreen({ page, desktop, open, leaveAuth, step, nextStep, name, setName, email, setEmail, password, setPassword,
  confirmation, setConfirmation, education, setEducation, notice, busy: submitting, authenticate }: {
  page: 'welcome' | 'login' | 'register'; desktop: boolean; open: (page: 'welcome' | 'login' | 'register' | 'home') => void;
  leaveAuth: () => void; step: 1 | 2; nextStep: () => void;
  name: string; setName: (value: string) => void; email: string; setEmail: (value: string) => void;
  password: string; setPassword: (value: string) => void; confirmation: string; setConfirmation: (value: string) => void;
  education: EducationDraft; setEducation: (value: EducationDraft) => void;
  notice: string; busy: boolean; authenticate: (google?: GoogleInput) => void;
}) {
  const [google, setGoogle] = useState<GoogleChoice>();
  const [googleError, setGoogleError] = useState('');
  const [checking, setChecking] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function prepare(idToken: string) {
    if (busy || checking || !mounted.current) return;
    setChecking(true); setGoogleError(''); setBasicError(''); setPassword(''); setConfirmation('');
    try {
      const result = await requestApi<Omit<GoogleChoice, 'idToken'>>('/auth/google/prepare', 'POST', {idToken});
      if (!mounted.current) return;
      if (result.action === 'login') authenticate({action:'login', idToken});
      else setGoogle({...result,idToken});
    } catch (e) {
      if (mounted.current) setGoogleError(e instanceof Error ? e.message : 'Vui lòng chọn lại Google.');
    } finally { if (mounted.current) setChecking(false); }
  }
  const [recovering, setRecovering] = useState(false);
  const [basicError, setBasicError] = useState('');
  const [educationReady, setEducationReady] = useState(false);
  const busy = submitting || checking;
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
            {!register && <Pressable accessibilityRole="button" style={auth.forgot} disabled={busy} onPress={() => {
              setPassword(''); setConfirmation(''); setRecovering(true);
            }}><Text style={auth.link}>Quên mật khẩu?</Text></Pressable>}
            {!register && <AuthButton label={busy ? 'Đang xử lý…' : 'Đăng nhập'} onPress={submit} disabled={busy} />}
            <View style={[auth.footer, !academic && {marginTop: 6}]}>
              {academic && <AuthButton label={busy ? 'Đang xử lý…' : 'Hoàn tất & Khám phá'} onPress={submit} disabled={busy || !educationReady} />}
              {register && !academic && <AuthButton label="Tiếp tục" icon="arrow-forward" onPress={advance} disabled={busy} />}
              {!academic && <>
                <View style={{flexDirection:'row', alignItems:'center', gap:12}}>
                  <View style={auth.rule} /><Text style={auth.hint}>hoặc</Text><View style={auth.rule} />
                </View>
                <GoogleButton disabled={busy || recovering || !!google} report={setGoogleError} accept={prepare} />
                {!!googleError && <Text accessibilityRole="alert" style={styles.notice}>{googleError}</Text>}
              </>}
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
    {google && <GoogleProfile choice={google} busy={busy} notice={notice} finish={authenticate}
      cancel={() => { setGoogle(undefined); setPassword(''); }} />}
    {recovering && <Recovery initial={email} close={value => {
      if (value) setEmail(value);
      setRecovering(false);
    }} />}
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
  rule: { flex:1, height:1, backgroundColor:'#D8E6DF' },
  forgot: { alignSelf: 'flex-end', minHeight: 36, justifyContent: 'center' },
  shade: { flex: 1, backgroundColor: 'rgba(6,32,24,0.56)' },
  recoveryScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 14 },
  recoveryCard: { width: '100%', maxWidth: 440, padding: 20, gap: 14, borderRadius: 20, backgroundColor: '#fff' },
  otp: { color: '#0F3D2E', borderWidth: 1, borderColor: '#ABCDBF', borderRadius: 14, fontSize: 23,
    padding: 12, letterSpacing: 6, textAlign: 'center', fontWeight: '700' },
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

function Recovery({ initial, close }: { initial: string; close: (email?: string) => void }) {
  const [step, setStep] = useState<'request'|'reset'|'done'>('request');
  const [email, setEmail] = useState(initial.trim());
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [until, setUntil] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setSeconds(left);
      if (!left) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [until]);
  function clearFields() {
    setPassword(''); setRepeat(''); setCode(''); setError('');
  }
  function back() {
    if (pending.current) return;
    if (step === 'reset') { clearFields(); setStep('request'); return; }
    close(step === 'done' ? email : undefined);
  }
  async function submit(reset: boolean) {
    if (pending.current) return;
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setError('Vui lòng nhập email hợp lệ.');
    if (reset) {
      if (code.length !== 6) return setError('Hãy nhập đủ 6 chữ số OTP.');
      if (password.length < 8) return setError('Mật khẩu mới cần có ít nhất 8 ký tự.');
      if (password !== repeat) return setError('Mật khẩu xác nhận chưa khớp.');
    }
    pending.current = true;
    setBusy(true); setError(''); Keyboard.dismiss();
    try {
      if (!reset) {
        const response = await requestApi<{retryAfter:number}>('/auth/forgot-password', 'POST', {email:address});
        setEmail(address); setCode(''); setSeconds(response.retryAfter);
        setUntil(Date.now() + response.retryAfter * 1000); setStep('reset');
      } else {
        await requestApi('/auth/reset-password', 'POST', {email:address, code, password});
        clearFields(); setUntil(0); setStep('done');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chưa xử lý được yêu cầu. Hãy thử lại.');
    } finally { pending.current = false; setBusy(false); }
  }
  const send = () => void submit(false);
  const reset = () => void submit(true);
  return <Modal transparent visible animationType="fade" onRequestClose={back}>
    <SafeAreaView style={auth.shade}>
      <KeyboardAvoidingView style={auth.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={auth.recoveryScroll}>
          <View style={auth.recoveryCard}>
            <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
              <Ionicons name={step === 'done' ? 'checkmark-circle' : 'lock-closed-outline'} color="#1B7F5A" size={30} />
              <Pressable accessibilityRole="button" accessibilityLabel="Đóng" style={auth.back} disabled={busy}
                onPress={() => close(step === 'done' ? email : undefined)}>
                <Ionicons name="close" color="#0F3D2E" size={22} />
              </Pressable>
            </View>
            <Text accessibilityRole="header" style={auth.heading}>{step === 'request' ? 'Quên mật khẩu?' :
              step === 'reset' ? 'Đặt lại mật khẩu' : 'Đã đổi mật khẩu'}</Text>
            {step === 'request' ? <>
              <Text style={auth.description}>Nhập email đã đăng ký EduShare để nhận mã OTP.</Text>
              <AuthInput label="Email đã đăng ký" icon="mail-outline" placeholder="Nhập địa chỉ email" email maxLength={254}
                value={email} change={value => { if (!pending.current) setEmail(value); }} submit={send} />
            </> : step === 'reset' ? <>
              <Text style={auth.description}>Nếu {email} đã đăng ký tài khoản sinh viên, bạn sẽ nhận được mã có hiệu lực trong 5 phút. Hãy kiểm tra cả thư rác.</Text>
              <TextInput accessibilityLabel="Mã OTP" keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
                placeholder="Mã OTP" placeholderTextColor="#637970" style={auth.otp} value={code} editable={!busy}
                onChangeText={value => setCode(value.replace(/\D/g, '').slice(0,6))} />
              <AuthInput label="Mật khẩu mới" icon="lock-closed-outline" placeholder="Ít nhất 8 ký tự" value={password}
                change={setPassword} secret maxLength={128} />
              <AuthInput label="Xác nhận mật khẩu mới" icon="lock-closed-outline" placeholder="Nhập lại mật khẩu mới"
                value={repeat} change={setRepeat} secret maxLength={128} submit={reset} />
              <View style={{flexDirection:'row', justifyContent:'space-between', flexWrap:'wrap'}}>
                <Pressable accessibilityRole="button" disabled={busy} onPress={back} style={auth.forgot}><Text style={auth.link}>Đổi email</Text></Pressable>
                <Pressable accessibilityRole="button" disabled={busy || seconds > 0} onPress={send} style={auth.forgot}>
                  <Text style={seconds ? auth.hint : auth.link}>{seconds ? 'Gửi lại sau ' + seconds + 's' : 'Gửi lại mã'}</Text>
                </Pressable>
              </View>
            </> : <Text style={auth.description}>Các phiên cũ đã đăng xuất. Hãy đăng nhập bằng mật khẩu mới.</Text>}
            {!!error && <Text accessibilityRole="alert" style={styles.notice}>{error}</Text>}
            <AuthButton label={busy ? 'Đang xử lý…' : step === 'request' ? 'Gửi mã OTP' : step === 'reset' ? 'Đổi mật khẩu' : 'Về đăng nhập'}
              disabled={busy} onPress={step === 'request' ? send : step === 'reset' ? reset : back} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

type GoogleChoice = { idToken:string; email:string; name:string; action:GoogleInput['action'] };
function GoogleProfile({choice,busy,notice,finish,cancel}: {
  choice:GoogleChoice; busy:boolean; notice:string; finish:(input:GoogleInput)=>void; cancel:()=>void;
}) {
  const [name,setName] = useState(choice.name);
  const [education,setEducation] = useState(emptyEducation);
  const [ready,setReady] = useState(false);
  const [password,setPassword] = useState('');
  const link = choice.action === 'link';
  function submit() {
    if (link) finish({action:'link',idToken:choice.idToken,password});
    else finish({action:'register',idToken:choice.idToken,name:name.trim(),...education});
  }
  return <Modal transparent visible animationType="fade" onRequestClose={() => { if (!busy) cancel(); }}>
    <SafeAreaView style={auth.shade}>
      <KeyboardAvoidingView style={auth.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={auth.recoveryScroll}>
          <View style={auth.recoveryCard}>
            <Text accessibilityRole="header" style={auth.heading}>{link ? 'Liên kết Google' : 'Hoàn tất hồ sơ'}</Text>
            <Text style={auth.link}>{choice.email}</Text>
            {link ? <>
              <Text style={auth.description}>Email này đã có tài khoản. Nhập mật khẩu EduShare một lần để liên kết và giữ nguyên tài liệu, giao dịch và EduPoints.</Text>
              <AuthInput label="Mật khẩu EduShare" placeholder="Nhập mật khẩu EduShare" icon="lock-closed-outline"
                secret maxLength={128} value={password} change={setPassword} />
            </> : <>
              <AuthInput label="Họ và tên" placeholder="Nhập họ và tên" icon="person-outline" maxLength={90} value={name} change={setName} />
              <EducationFields value={education} change={setEducation} onReadyChange={setReady} />
            </>}
            {!!notice && <Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>}
            <AuthButton label={busy ? 'Đang xử lý…' : link ? 'Liên kết và đăng nhập' : 'Tạo tài khoản EduShare'}
              onPress={submit} disabled={busy || (link ? password.length < 8 : !name.trim() || !ready)} />
            <Pressable accessibilityRole="button" disabled={busy} onPress={cancel} style={{alignSelf:'center',padding:8}}>
              <Text style={auth.link}>Hủy</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
