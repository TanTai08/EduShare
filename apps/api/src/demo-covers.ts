import { readFileSync } from 'node:fs';
import { demoId, communityDemoId, communityDemoRegions } from './demo-fixtures.js';
import { models } from './models.js';

function referenceCover(file: string, coverSource: string) {
  const image = readFileSync(new URL('../assets/demo-covers/' + file + '.jpg', import.meta.url));
  return { cover: 'data:image/jpeg;base64,' + image.toString('base64'), coverSource };
}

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

export function demoCoverFor(listing: { type: string; subject: string }) {
  return listing.type === 'sale' ? referenceCovers[listing.subject] : undefined;
}

export async function updateDemoCovers() {
  const communityIds = communityDemoRegions.flatMap(region => Array.from({ length: region.size },
    (_, offset) => communityDemoId('document', region.start + offset)));
  const baseIds = ['dn-sale', 'hue-sale', 'pending-2', 'pending-5', 'pending-8'].map(key => demoId(key));
  const noCover = { $or: [{ cover: null }, { cover: '' }] };
  const fixture = {
    _id: { $in: [...baseIds, ...communityIds] },
    type: 'sale',
    status: { $in: ['approved', 'pending', 'revision'] },
  };
  const result = await models.docs.bulkWrite(Object.entries(referenceCovers).map(([subject, cover]) => ({
    updateMany: { filter: { ...fixture, ...noCover, subject }, update: { $set: cover }, timestamps: false },
  })));
  return result.modifiedCount;
}
