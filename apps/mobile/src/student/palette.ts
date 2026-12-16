import { Platform } from 'react-native';
import { palette as ice } from '../components/workspacePalette';

const wide = {
  uploadStart: '#083344', uploadEnd: '#0D7490', launch: '#E59A24', tab: ice.tint, tabBorder: ice.primary,
  ...ice, pdfBadge: '#E2F3FA', pdfInk: '#14566A', accent: ice.primary, onAccent: '#fff', reader: ice.primaryHover,
  walletStart: ice.navy, walletEnd: ice.primary, walletText: '#fff', walletHint: ice.tint,
};
const mobile: typeof wide = {
  ...wide, uploadStart: '#1C1C1C', uploadEnd: '#363636', launch: '#FFCA28', tab: '#FFCA28', tabBorder: '#FFCA28',
  pdfBadge: '#FFF0BC', pdfInk: '#1C1C1C', ink: '#1C1C1C', primary: '#1C1C1C', primaryHover: '#242424', navy: '#1C1C1C',
  muted: '#616265', secondary: '#535456', line: '#E3E4E5', canvas: '#FFFFFF',
  search: '#F2F3F4', tint: '#F2F3F4', selected: '#FFF0BC', rail: '#FFFFFF',
  railHover: '#EAEAEA', railActive: '#1C1C1C', railText: '#1C1C1C', railIcon: '#252525',
  bannerStart: '#FFF4CE', bannerEnd: '#FFCA28', accent: '#FFCA28', onAccent: '#1C1C1C',
  reader: '#FFCA28', walletStart: '#FFCA28', walletEnd: '#FFD658', walletText: '#1C1C1C', walletHint: '#423818',
};

// Static StyleSheets need to follow window resizing on web without remounting the app.
export const studentCSS = '@media (max-width: 899.98px){:root{' +
  Object.entries(mobile).map(([key, color]) => '--student-' + key + ':' + color).join(';') + '}}';
export const palette: typeof wide = Platform.OS === 'web'
  ? Object.fromEntries(Object.entries(wide).map(([key, color]) => [key, 'var(--student-' + key + ', ' + color + ')'])) as typeof wide
  : mobile;
