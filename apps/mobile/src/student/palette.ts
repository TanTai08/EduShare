// Khai báo bảng màu dùng cho giao diện sinh viên.
import { palette as workspace } from '../components/workspacePalette';

export const palette = {
  ...workspace, canvas: workspace.tint,
  launch: workspace.accent, tab: workspace.accent, tabBorder: workspace.accent,
  pdfBadge: workspace.selected, pdfInk: workspace.ink, reader: workspace.accent,
  walletStart: workspace.accent, walletEnd: '#FFD245', walletText: workspace.ink, walletHint: '#423818',
};
