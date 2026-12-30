// Tìm kiếm, lọc tài liệu và tổng hợp đánh giá người đăng.
import type { PipelineStage } from 'mongoose';
import { z } from 'zod';
import { academicRegions, discoverySorts } from '../../../../../packages/contracts/index.js';
import { models } from '../../models.js';
import { findSchool, listSchools, schoolIdsInRegion } from '../academic/catalog.js';
import { assistantTermPattern, normalizeAssistantText } from '../ai/assistant.js';

const sortNewest = { createdAt: -1, _id: -1 } as const;

export const discoveryQuery = {
  school: z.string().min(1).max(100).optional(),
  viewerSchool: z.string().min(1).max(100).optional(),
  schoolRegion: z.string().refine(value => academicRegions.some(region => region.name === value)).optional(),
  sort: z.enum(discoverySorts.map(([value]) => value) as [typeof discoverySorts[number][0], ...typeof discoverySorts[number][0][]]).optional(),
};
type Filters = z.infer<z.ZodObject<typeof discoveryQuery>> & { region?: string };

export async function discoveryConditions({ school, schoolRegion }: Filters): Promise<Record<string, unknown>[]> {
  if (school) {
    if (schoolRegion && findSchool(school)?.region !== schoolRegion) return [{ owner: { $in: [] } }];
    const owners = await models.users.find({ schoolId: school }).distinct('_id');
    return [{ owner: { $in: owners.map(String) } }];
  }
  if (!schoolRegion) return [];
  const owners = await models.users.find({ $or: [
    { schoolId: { $in: schoolIdsInRegion(schoolRegion) } },
    { region: schoolRegion, customSchool: { $type: 'string', $ne: '' } },
  ] }).distinct('_id');
  return [{ owner: { $in: owners.map(String) } }];
}

export async function searchDiscovery(keyword: string) {
  const terms = (normalizeAssistantText(keyword).match(/[a-z0-9]+/g) ?? []).slice(0, 8);
  if (!terms.length) return [];
  const patterns = terms.map(assistantTermPattern);
  const schoolIds = listSchools().filter(school => patterns.every(pattern => pattern.test(school.name))).map(school => school.id);
  const owners = await models.users.find({ $or: [
    { schoolId: { $in: schoolIds } },
    ...['name', 'customSchool'].map(field => ({ $and: patterns.map(pattern => ({ [field]: pattern })) })),
  ] }).distinct('_id');
  return [{ $or: [
    ...['title', 'subject', 'category', 'description'].map(field => ({
      $and: patterns.map(pattern => ({ [field]: pattern })),
    })),
    ...(owners.length ? [{ owner: { $in: owners.map(String) } }] : []),
  ] }];
}

export async function discoveryOwnerRatings(owners: string[]) {
  if (!owners.length) return new Map<string, number>();
  const ratings = await models.reviews.aggregate<{ _id: string; rating: number }>([
    { $match: { to: { $in: [...new Set(owners)] } } },
    { $group: { _id: '$to', rating: { $avg: '$rating' } } },
  ]);
  return new Map(ratings.map(({ _id, rating }) => [_id, rating]));
}

export async function discoveryRanking(query: Filters): Promise<PipelineStage[]> {
  if (!query.sort || query.sort === 'recent') return [];
  const counts: PipelineStage[] = [{ $set: { downloadCount: { $ifNull: ['$downloadCount', 0] } } }];
  if (query.sort === 'downloads') return [...counts, { $sort: { downloadCount: -1, ...sortNewest } }];
  if (query.sort === 'reputation') return [
    { $lookup: { from: models.reviews.collection.name, localField: 'owner', foreignField: 'to',
      pipeline: [{ $group: { _id: null, rating: { $avg: '$rating' }, count: { $sum: 1 } } }], as: '_reviewStats' } },
    { $set: { ownerRating: { $arrayElemAt: ['$_reviewStats.rating', 0] }, ownerReviewCount: { $arrayElemAt: ['$_reviewStats.count', 0] } } },
    { $sort: { ownerRating: -1, ownerReviewCount: -1, ...sortNewest } },
    { $unset: ['_reviewStats', 'ownerReviewCount'] },
  ];
  const school = query.viewerSchool && findSchool(query.viewerSchool);
  const region = school ? school.region : query.region;
  const local = region ? await models.users.find({ $or: [{ region },
    { region: { $exists: false }, schoolId: { $in: schoolIdsInRegion(region) } }],
  }).select('schoolId').lean() : [];
  const schoolOwners = school ? local.filter(owner => owner.schoolId === school.id).map(owner => String(owner._id)) : [];
  const localOwners = local.map(owner => String(owner._id));
  return [
    { $set: { _nearSchool: { $cond: [{ $in: ['$owner', schoolOwners] }, 2,
      { $cond: [{ $in: ['$owner', localOwners] }, 1, 0] }] } } },
    { $sort: { _nearSchool: -1, ...sortNewest } },
    { $unset: '_nearSchool' },
  ];
}
