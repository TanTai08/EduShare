// Thiết lập bố cục gốc cho các màn hình Expo Router.
import { useFonts } from 'expo-font';
import { fonts } from '../src/components/Typography';
import { Stack } from 'expo-router';
import { AuthProvider } from '../src/context/AuthContext';

export default function Layout() {
  const [loaded, error] = useFonts(fonts);
  if (!loaded && !error) return null;
  return <AuthProvider><Stack screenOptions={{ headerShown: false }} /></AuthProvider>;
}
