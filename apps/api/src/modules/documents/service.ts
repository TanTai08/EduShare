import type { InferSchemaType, PipelineStage, Types } from 'mongoose';
import { bookCategoryAliases, bookListingCategory, listingCategory, listingTypes, pdfListingCategory, photoListingCategory, publishedListingTypes, type ListingType } from '../../../../../packages/contracts/index.js';
import { models } from '../../models.js';
import { publicUser } from '../users/profile.js';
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

export async function findAvailableDocuments(match: Record<string, unknown>, limit: number, fields?: Record<string, 1>, ranking: PipelineStage[] = []) {
  return models.docs.aggregate<StoredDocument>([
    { $match: { $and: [match, { type: { $in: publishedListingTypes } }] } },
    { $sort: { createdAt: -1 } },
    { $project: { pdf: 0, storedPdfUrl: 0, pdfThumbnail: 0, obsoleteWordUrl: 0 } },
    { $set: { listingId: { $toString: '$_id' } } },
    { $lookup: {
      from: models.deals.collection.name,
      localField: 'listingId',
      foreignField: 'doc',
      pipeline: [{ $match: { status: 'completed' } }, { $limit: 1 }, { $project: { _id: 1 } }],
      as: 'completedDeals',
    } },
    { $match: { $or: [{ type: 'digital' }, { 'completedDeals.0': { $exists: false } }] } },
    ...ranking,
    { $limit: limit },
    { $project: fields ?? { listingId: 0, completedDeals: 0 } },
  ]);
}

async function serialize(item: Document, fulfilled?: boolean) {
  const user = await models.users.findById(item.owner);
  const { pdf: _pdf, storedPdfUrl: _storedPdfUrl, obsoleteWordUrl: _obsoleteWordUrl, pdfThumbnail: _pdfThumbnail, ...data } = item.toObject();
  const type = item.type;
  const category = listingTypes.some(value => value === type) ? listingCategory(type as ListingType, data.category) : data.category;
  const studyAvailable = type === 'digital' && !!item.fileName && !item.fileUrl;
  return { ...data, category, studyAvailable,
    ...(studyAvailable && isWordFormat(item.fileFormat) && { fileFormat: 'pdf', fileName: readingFileName(item), sourceFileFormat: item.fileFormat }), id: item.id, owner: user ? publicUser(user) : null, fulfilled };
}

export function serializeDoc(item: Document) {
  return serialize(item);
}

export async function serializeDocuments(items: Document[]) {
  const physicalIds = items.filter(item => item.type && item.type !== 'digital').map(item => item.id);
  const fulfilled = new Set(physicalIds.length ? await models.deals.distinct('doc', {
    doc: { $in: physicalIds }, status: 'completed',
  }) : []);
  return Promise.all(items.map(item => serialize(item, fulfilled.has(item.id))));
}
