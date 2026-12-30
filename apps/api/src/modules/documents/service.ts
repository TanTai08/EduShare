// Kiểm tra tài liệu khả dụng và chuẩn bị dữ liệu bài đăng trả về ứng dụng.
import { visibleFeedback } from '../moderation/feedback.js';
import type { InferSchemaType, PipelineStage, Types } from 'mongoose';
import { bookCategoryAliases, bookListingCategory, listingCategory, listingTypes, pdfListingCategory, photoListingCategory, publishedListingTypes, type ListingType } from '../../../../../packages/contracts/index.js';
import { models } from '../../models.js';
import { thumbnail } from './thumbnail.js';
import { publicUser, type User } from '../users/profile.js';
import { isWordFormat, readingFileName } from './reading-pdf.js';

type Document = InstanceType<typeof models.docs>;
type StoredDocument = InferSchemaType<typeof models.docs.schema> & { _id: Types.ObjectId; ownerRating?: number };

const storedCategory = { $trim: { input: { $convert: { input: '$category', to: 'string', onError: '', onNull: '' } } } };
export const listingCategoryExpression = {
  $switch: {
    branches: [
      { case: { $eq: ['$type', 'digital'] }, then: pdfListingCategory },
      { case: { $eq: ['$type', 'gift'] }, then: photoListingCategory },
      { case: { $eq: ['$type', 'barter'] }, then: bookListingCategory },
      { case: { $regexMatch: { input: storedCategory, regex: '^(?:' + bookCategoryAliases.join('|') + ')$', options: 'i' } },
        then: bookListingCategory },
    ],
    default: photoListingCategory,
  },
};

export async function findAvailableDocuments(match: Record<string, unknown>, limit: number, fields?: Record<string, 1>, ranking: PipelineStage[] = [], offset = 0) {
  const unavailable = await models.users.distinct('_id', { status: { $in: ['locked', 'restricted'] } });
  return models.docs.aggregate<StoredDocument>([
    { $match: { $and: [match, { owner: { $nin: unavailable.map(String) }, type: { $in: publishedListingTypes } }] } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $project: { pdf: 0, coverHash: 0, coverGrid: 0, storedPdfUrl: 0, pdfThumbnail: 0, obsoleteWordUrl: 0 } },
    { $set: { listingId: { $toString: '$_id' } } },
    { $lookup: {
      from: models.deals.collection.name,
      localField: 'listingId',
      foreignField: 'doc',
      pipeline: [{ $match: { status: { $in: ['requested', 'scheduled', 'waiting', 'completed'] } } }, { $limit: 1 }, { $project: { _id: 1 } }],
      as: 'claims',
    } },
    { $match: { $or: [{ type: 'digital' }, { 'claims.0': { $exists: false } }] } },
    ...ranking,
    { $skip: offset },
    { $limit: limit },
    { $project: fields ?? { listingId: 0, claims: 0 } },
  ]);
}

function serialize(item: Document, user: User | null, state?: string) {
  const { pdf: _pdf, coverHash: _coverHash, coverGrid: _coverGrid, storedPdfUrl: _storedPdfUrl, obsoleteWordUrl: _obsoleteWordUrl, pdfThumbnail: _pdfThumbnail, ...data } = item.toObject();
  const type = item.type;
  const category = listingTypes.some(value => value === type) ? listingCategory(type as ListingType, data.category) : data.category;
  const studyAvailable = type === 'digital' && !!item.fileName && !item.fileUrl;
  return { ...data, feedback: visibleFeedback(data.feedback), category, studyAvailable,
    ...(studyAvailable && isWordFormat(item.fileFormat) && { fileFormat: 'pdf', fileName: readingFileName(item), sourceFileFormat: item.fileFormat }), id: item.id, owner: user ? publicUser(user) : null,
    fulfilled: state === 'completed',
    reservation: user?.status === 'locked' || user?.status === 'restricted' ? 'unavailable' :
      state === 'requested' ? 'requested' : state === 'scheduled' || state === 'waiting' ? 'scheduled' : undefined };
}

const ownerFields = 'name schoolId customSchool region avatar status';

export async function serializeDoc(item: Document) {
  return serialize(item, await models.users.findById(item.owner).select(ownerFields));
}

// Catalog queries already exclude claimed documents. Library and detail need claim states.
export async function serializeBatch(items: Document[], previews = false, states = new Map<string, string | undefined>()) {
  const ids = [...new Set(items.flatMap(item => item.owner ? [item.owner] : []))];
  const owners = ids.length ? await models.users.find({ _id: { $in: ids } }).select(ownerFields) : [];
  const byId = new Map(owners.map(user => [user.id, user]));
  return Promise.all(items.map(async item => {
    const row = serialize(item, byId.get(item.owner) ?? null, states.get(item.id));
    if (previews && row.cover) row.cover = await thumbnail(row.cover);
    return row;
  }));
}

export async function serializeDocuments(items: Document[]) {
  const physicalIds = items.filter(item => item.type && item.type !== 'digital').map(item => item.id);
  const claims = physicalIds.length ? await models.deals.find({
    doc: { $in: physicalIds }, status: { $in: ['requested', 'scheduled', 'waiting', 'completed'] },
  }).select('doc status').lean() : [];
  const states = new Map(claims.map(c => [c.doc!, c.status ?? undefined]));
  return serializeBatch(items, false, states);
}
