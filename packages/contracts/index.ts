// Khai báo kiểu dữ liệu và hằng số dùng chung giữa Frontend và Backend.
export const pdfUploadMaxMb = 10;
export const pdfUploadMaxBytes = pdfUploadMaxMb * 1_000_000;
export const pdfUploadMaxBase64 = Math.ceil(pdfUploadMaxBytes / 3) * 4;

export const pdfHeaderSearchBytes = 1024;
const pdfSignature = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const isAsciiDigit = (byte: number) => byte >= 0x30 && byte <= 0x39;

export function hasPdfHeader(bytes: Uint8Array) {
  const end = Math.min(bytes.length, pdfHeaderSearchBytes);
  for (let offset = 0; offset + 8 <= end; offset++) {
    if (pdfSignature.every((byte, index) => bytes[offset + index] === byte)
      && isAsciiDigit(bytes[offset + 5]) && bytes[offset + 6] === 0x2e && isAsciiDigit(bytes[offset + 7])) return true;
  }
  return false;
}

export const documentFileTypes = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
} as const;
export type DocumentFileFormat = keyof typeof documentFileTypes;
export function documentFileFormat(name?: string): DocumentFileFormat | undefined {
  return /\.(pdf|docx?)$/i.exec(name ?? '')?.[1]?.toLowerCase() as DocumentFileFormat | undefined;
}

export const schools = [
  { id: 'vku', name: 'ĐH CNTT & TT Việt – Hàn', region: 'Đà Nẵng' },
  { id: 'dut', name: 'ĐH Bách khoa Đà Nẵng', region: 'Đà Nẵng' },
  { id: 'husc', name: 'ĐH Khoa học, Đại học Huế', region: 'Huế' },
  { id: 'hueedu', name: 'ĐH Sư phạm, Đại học Huế', region: 'Huế' },
] as const;

const legacyRegionNames = [
  'Đà Nẵng', 'Huế', 'Hà Nội', 'TP. Hồ Chí Minh', 'Hải Phòng', 'Cần Thơ', 'An Giang', 'Bà Rịa - Vũng Tàu',
  'Bạc Liêu', 'Bắc Giang', 'Bắc Kạn', 'Bắc Ninh', 'Bến Tre', 'Bình Dương', 'Bình Định', 'Bình Phước',
  'Bình Thuận', 'Cà Mau', 'Cao Bằng', 'Đắk Lắk', 'Đắk Nông', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp',
  'Gia Lai', 'Hà Giang', 'Hà Nam', 'Hà Tĩnh', 'Hải Dương', 'Hậu Giang', 'Hòa Bình', 'Hưng Yên', 'Khánh Hòa',
  'Kiên Giang', 'Kon Tum', 'Lai Châu', 'Lạng Sơn', 'Lào Cai', 'Lâm Đồng', 'Long An', 'Nam Định', 'Nghệ An',
  'Ninh Bình', 'Ninh Thuận', 'Phú Thọ', 'Phú Yên', 'Quảng Bình', 'Quảng Nam', 'Quảng Ngãi', 'Quảng Ninh',
  'Quảng Trị', 'Sóc Trăng', 'Sơn La', 'Tây Ninh', 'Thái Bình', 'Thái Nguyên', 'Thanh Hóa', 'Tiền Giang',
  'Trà Vinh', 'Tuyên Quang', 'Vĩnh Long', 'Vĩnh Phúc', 'Yên Bái',
] as const;
export type AcademicRegion = { id: string; name: string };
export const academicRegions: readonly AcademicRegion[] = legacyRegionNames.map(name => ({
  name,
  id: name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
}));
export const customSchoolId = 'custom';
export type AcademicSchool = { id: string; name: string; region: string };
export type AcademicMajor = {
  id: string; code?: string; name: string; specializations: { id: string; name: string }[];
};
export type EducationSelection = { schoolId: string; majorId?: string; specializationId?: string; customSchool?: string; customMajor?: string; region?: string };

export const publishedListingTypes = ['digital', 'points', 'sale'] as const;
export type PublishedListingType = typeof publishedListingTypes[number];
export const listingTypes = [...publishedListingTypes, 'gift', 'barter'] as const;
export const isPublishedListingType = (value: unknown): value is PublishedListingType =>
  publishedListingTypes.some(type => type === value);
export type ListingType = typeof listingTypes[number];
export const barterListingTypes = ['sale', 'points', 'barter'] as const;
export type DealStatus = 'requested' | 'scheduled' | 'waiting' | 'completed' | 'cancelled';
export const chatAttachmentMaxBytes = 5_000_000;
export type ChatAttachment = { kind: 'image' | 'file'; name: string; size: number; mime: string };
export type PublicUser = { id: string; name: string; school: string; region: string; avatar?: string };
export type SessionUser = PublicUser & { points: number; saved: string[]; role: 'student' | 'admin'; schoolId?: string; majorId?: string; major?: string; customSchool?: string; customMajor?: string; specializationId?: string; specialization?: string };
export type Listing = {
  id: string; title: string; subject: string; category: string; description: string;
  type: ListingType; price: number; cover?: string; coverSource?: string; coverIllustration?: boolean;
  fileUrl?: string; fileName?: string; fileFormat?: DocumentFileFormat; sourceFileFormat?: 'doc' | 'docx'; owner: PublicUser;
  fulfilled?: boolean; reservation?: 'requested' | 'scheduled' | 'unavailable'; condition?: string; studyAvailable?: boolean; pdfPageCount?: number; hasPdfThumbnail?: boolean;
  ownerRating?: number;
  status: 'pending' | 'approved' | 'revision' | 'rejected' | 'removed'; feedback?: string;
};
export const discoverySorts = [
  ['recent', 'Mới đăng nhất'], ['downloads', 'Tải nhiều nhất'],
  ['reputation', 'Đánh giá uy tín cao nhất'], ['near-school', 'Gần trường tôi nhất'],
] as const;
export type DiscoveryFilters = {
  school: string;
  schoolRegion: string;
  sort: typeof discoverySorts[number][0];
};

export const listingLabels: Record<ListingType, string> = {
  digital: 'File miễn phí', sale: 'Bán VNĐ', points: 'Đổi điểm (EduPoints)', gift: 'Tặng 0đ', barter: 'Đổi sách 1-1',
};
export type AssistantSource = Pick<Listing, 'id' | 'title'> & Partial<Pick<Listing,
  'type' | 'subject' | 'price' | 'pdfPageCount' | 'hasPdfThumbnail' | 'fileFormat' | 'cover'>> & {
  school?: string; region?: string;
};

export const pdfListingCategory = 'File PDF';
export const bookListingCategory = 'Sách & giáo trình';
export const photoListingCategory = 'Tài liệu photo';
export const bookCategoryAliases = [bookListingCategory, 'Giáo trình', 'Sách giáo trình', 'Sách'];
export const printedListingCategories = [bookListingCategory, photoListingCategory] as const;
export type PrintedListingCategory = typeof printedListingCategories[number];
export const listingCategories = [pdfListingCategory, ...printedListingCategories] as const;
export const pdfDailyRewardLimit = 2;
export const handoffDailyRewardLimit = 2;
export const pointsShareReward = 10;
export const standardHandoffReward = 5;
export const pdfRewardBands = [
  { min: 1, label: '1–4 trang', points: 2 },
  { min: 5, label: '5–14 trang', points: 3 },
  { min: 15, label: 'Từ 15 trang', points: 5 },
] as const;
export function pdfApprovalPoints(pages: number) {
  let points = 0;
  for (const band of pdfRewardBands) {
    if (pages >= band.min) points = band.points;
  }
  return points;
}
export function listingCategory(type: ListingType, value?: string | null) {
  if (type === 'digital') return pdfListingCategory;
  const name = value?.trim().toLowerCase();
  return type === 'barter' || (type !== 'gift' && bookCategoryAliases.some(label => label.toLowerCase() === name))
    ? bookListingCategory : photoListingCategory;
}

export const listingTextFields = {
  title: { label: 'Tên tài liệu', max: 130 },
  subject: { label: 'Môn học', max: 90 },
  description: { label: 'Mô tả', max: 1200 },
} as const;
export type ListingTextField = keyof typeof listingTextFields;
export const listingTextKeys = Object.keys(listingTextFields) as ListingTextField[];
export type CoverSuggestion = Record<ListingTextField, string> & { category?: PrintedListingCategory };

export function listingTextError(key: ListingTextField, value: string) {
  const { label, max } = listingTextFields[key];
  if (key !== 'description' && !value.trim()) return 'Vui lòng điền ' + label.toLocaleLowerCase('vi') + '.';
  if (value.trim().length > max) return label + ' tối đa ' + max + ' ký tự.';
}

export const maximumSalePrice = 100_000_000;
export function exchangePointRange(category?: string | null) {
  return listingCategory('points', category) === bookListingCategory ? { min: 15, max: 35 } : { min: 5, max: 15 };
}
export function listingPriceError(type: 'sale' | 'points', price: number, category?: string | null) {
  if (type === 'sale') return Number.isInteger(price) && price >= 1 && price <= maximumSalePrice ? undefined : listingPriceErrors.sale;
  const { min, max } = exchangePointRange(category);
  if (!Number.isInteger(price) || price < min || price > max) return 'Điểm quy đổi phải là số nguyên từ ' + min + ' đến ' + max + '.';
}
export const listingPriceErrors = {
  sale: 'Giá bán phải là số nguyên từ 1 đến 100.000.000 đồng.',
};

export function isListingPdfUrl(value: string) {
  if (value.length > 2_000) return false;
  try {
    const url = new URL(value);
    return /^https:\/\//i.test(value) && url.protocol === 'https:' && !!url.hostname;
  } catch {
    return false;
  }
}
