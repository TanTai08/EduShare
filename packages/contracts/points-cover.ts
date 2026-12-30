// Phân loại ảnh bìa cho tài liệu đổi bằng EduPoints.
export const photocopyCategories = ['Sách photo', 'Đề cương bản in'];
export const textbookCategory = 'Giáo trình';

export function pointsCoverKind(category?: string) {
  if (category === textbookCategory) return 'textbook';
  if (category && photocopyCategories.includes(category)) return 'photocopy';
  return 'slides';
}
