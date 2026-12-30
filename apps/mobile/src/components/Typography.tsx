// Định dạng văn bản và phông chữ dùng chung trong ứng dụng.
import type { ComponentPropsWithRef } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeInput, type StyleProp, type TextStyle } from 'react-native';
import { isLoaded } from 'expo-font';
import { BeVietnamPro_400Regular } from '@expo-google-fonts/be-vietnam-pro/400Regular';
import { BeVietnamPro_500Medium } from '@expo-google-fonts/be-vietnam-pro/500Medium';
import { BeVietnamPro_600SemiBold } from '@expo-google-fonts/be-vietnam-pro/600SemiBold';
import { BeVietnamPro_700Bold } from '@expo-google-fonts/be-vietnam-pro/700Bold';
import { BeVietnamPro_800ExtraBold } from '@expo-google-fonts/be-vietnam-pro/800ExtraBold';
import { BeVietnamPro_900Black } from '@expo-google-fonts/be-vietnam-pro/900Black';

export const fonts = {
  BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold, BeVietnamPro_800ExtraBold, BeVietnamPro_900Black,
};

const family: Record<number, string> = {
  400: 'BeVietnamPro_400Regular', 500: 'BeVietnamPro_500Medium',
  600: 'BeVietnamPro_600SemiBold', 700: 'BeVietnamPro_700Bold',
  800: 'BeVietnamPro_800ExtraBold', 900: 'BeVietnamPro_900Black',
};

function face(style: StyleProp<TextStyle>, documentTitle = false): TextStyle {
  const weight = StyleSheet.flatten(style)?.fontWeight;
  const value = documentTitle ? 600 : weight === 'bold' ? 700 : Number(weight) || 400;
  const fontFamily = family[value] ?? family[400];
  // Each Expo alias loads a separate weight. Avoid a second synthetic bold pass.
  if (isLoaded(fontFamily)) return { fontFamily, fontWeight: 'normal' };
  return documentTitle ? { fontWeight: '600' } : {};
}

export function Text({ style, documentTitle, ...props }: ComponentPropsWithRef<typeof NativeText> & { documentTitle?: boolean }) {
  return <NativeText {...props} style={[style, face(style, documentTitle)]} />;
}

export function TextInput({ style, ...props }: ComponentPropsWithRef<typeof NativeInput>) {
  return <NativeInput {...props} style={[style, face(style)]} />;
}
