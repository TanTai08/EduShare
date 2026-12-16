import { Platform } from 'react-native';
import { studentCSS } from '../src/student/palette';
import { useFonts } from 'expo-font';
import { fonts } from '../src/components/Typography';
import { Stack } from 'expo-router';
import { AuthProvider } from '../src/context/AuthContext';

export default function Layout() {
  const [loaded, error] = useFonts(fonts);
  if (!loaded && !error) return null;
  return <AuthProvider>{Platform.OS === 'web' && <style>{studentCSS}</style>}<Stack screenOptions={{ headerShown: false }} /></AuthProvider>;
}
