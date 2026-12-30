// Chọn và cập nhật ảnh bìa cho các bài đăng thử nghiệm.
import { readFileSync } from 'node:fs';
import { photocopyCategories, pointsCoverKind, textbookCategory } from '../../../packages/contracts/points-cover.js';
import { demoId, communityDemoId, communityDemoRegions } from './demo-fixtures.js';
import { models } from './models.js';

const coverImage = (url: URL) => 'data:image/jpeg;base64,' + readFileSync(url).toString('base64');

const referenceCover = (file: string, coverSource: string) => ({
  cover: coverImage(new URL('../assets/demo-covers/' + file + '.jpg', import.meta.url)), coverSource,
});

const referenceCovers: Record<string, { cover: string; coverSource: string }> = {
  'Cấu trúc dữ liệu': referenceCover('data-structures',
    'https://mitpress.mit.edu/9780262046305/introduction-to-algorithms/'),
  'Mạng máy tính': referenceCover('networking',
    'https://books.google.com/books?vid=ISBN9780133594140'),
  'Cơ sở dữ liệu': referenceCover('databases',
    'https://opentextbc.ca/dbdesign01/'),
  'Xác suất thống kê': referenceCover('statistics',
    'https://books.google.com/books?vid=ISBN9780321924599'),
  'Toán rời rạc': referenceCover('discrete-math',
    'https://discrete.openmathbooks.org/'),
  'Lập trình Python': referenceCover('python',
    'https://books.google.com/books?vid=ISBN9781718502703'),
  'Hệ điều hành': referenceCover('operating-systems',
    'https://pages.cs.wisc.edu/~remzi/OSTEP/'),
  'Lập trình Java': referenceCover('java',
    'https://books.google.com/books?vid=ISBN9781491910771'),
  'An toàn thông tin': referenceCover('security',
    'https://www.cl.cam.ac.uk/~rja14/book.html'),
  'Thiết kế giao diện': referenceCover('interface-design',
    'https://www.oreilly.com/library/view/designing-interfaces-3rd/9781492051954/'),
};

const pointsImage = (file: string) => coverImage(new URL('../../../packages/contracts/assets/points-covers/' + file + '.jpg', import.meta.url));
const pointsCovers = {
  slides: pointsImage('printed-slides'),
  photocopy: pointsImage('photocopied-book'),
  textbook: pointsImage('well-kept-book'),
};

const pointsExamples = [
  { title: 'Slide in Lập trình Java', subject: 'Lập trình Java', category: 'Slide bản in',
    condition: 'In đen trắng, có ghim góc, giấy phẳng', price: 8, cover: pointsCovers.slides },
  { title: 'Sách photo Mạng máy tính', subject: 'Mạng máy tính', category: 'Sách photo',
    condition: 'Bản photo đóng gáy lò xo, các trang rõ nét', price: 12, cover: pointsCovers.photocopy },
  { title: 'Giáo trình Cấu trúc dữ liệu', subject: 'Cấu trúc dữ liệu', category: textbookCategory,
    condition: 'Sách còn mới, bìa phẳng, không ghi chú', price: 20, cover: pointsCovers.textbook },
];

export function demoCoverFor(listing: { type: string; subject: string; category: string }) {
  if (listing.type === 'points') {
    return { cover: pointsCovers[pointsCoverKind(listing.category)], coverIllustration: true };
  }
  return listing.type === 'sale' ? referenceCovers[listing.subject] : undefined;
}

export function communityPointsListings(owners: ReadonlySet<string>) {
  return communityDemoRegions.flatMap(region => pointsExamples.flatMap((example, index) => {
    const owner = String(communityDemoId('user', region.start + index));
    if (!owners.has(owner)) return [];
    const now = new Date();
    return [{
      ...example, _id: communityDemoId('points-listing', region.start + index), owner, type: 'points' as const,
      coverIllustration: true, status: 'approved',
      description: 'Bài đổi điểm mẫu tại ' + region.name + '. Hẹn nhận trực tiếp trong khu vực.',
      approvedAt: now, submittedAt: now, createdAt: now, updatedAt: now,
    }];
  }));
}

export async function updateDemoCovers() {
  const communityIds = communityDemoRegions.flatMap(region => Array.from({ length: region.size },
    (_, offset) => communityDemoId('document', region.start + offset)));
  const baseIds = ['dn-sale', 'hue-sale', 'pending-2', 'pending-5', 'pending-8',
    'dn-points', 'hue-points', 'pending-3', 'pending-6', 'pending-9'].map(key => demoId(key));
  const noCover = { $or: [{ cover: null }, { cover: /^\s*$/ }] };
  const fixture = {
    _id: { $in: [...baseIds, ...communityIds] },
    status: { $in: ['approved', 'pending', 'revision'] },
  };
  const sales = Object.entries(referenceCovers).map(([subject, cover]) => ({
    updateMany: { filter: { ...fixture, ...noCover, type: 'sale', subject }, update: { $set: cover }, timestamps: false as const },
  }));
  const points = [
    { category: { $in: photocopyCategories }, cover: pointsCovers.photocopy },
    { category: textbookCategory, cover: pointsCovers.textbook },
    { category: { $nin: [...photocopyCategories, textbookCategory] }, cover: pointsCovers.slides },
  ].map(({ category, cover }) => ({ updateMany: {
    filter: { ...fixture, ...noCover, type: 'points', category },
    update: { $set: { cover, coverIllustration: true } }, timestamps: false as const,
  } }));
  const owners = await models.users.find({
    _id: { $in: communityDemoRegions.flatMap(region => pointsExamples.map((_, index) => communityDemoId('user', region.start + index))) },
    status: 'active',
  }).select('_id').lean();
  const listings = communityPointsListings(new Set(owners.map(owner => String(owner._id))));
  const inserts = listings.map(({ _id, ...fields }) => ({ updateOne: {
    filter: { _id }, update: { $setOnInsert: fields }, upsert: true, timestamps: false as const,
  } }));
  const result = await models.docs.bulkWrite([...sales, ...points, ...inserts]);
  return { updated: result.modifiedCount, created: result.upsertedCount };
}
