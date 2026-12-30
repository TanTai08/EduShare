// Xác định phạm vi dữ liệu quản trị theo các bộ lọc.
import { Types } from 'mongoose';
import { z } from 'zod';
import { models } from '../../models.js';
import { academicRegions } from '../../../../../packages/contracts/index.js';
import { listMajors } from '../academic/catalog.js';
import { directory } from './schools.js';

const day = 86400000;
const date = z.string().date();
const query = z
  .object({
    region: z
      .string()
      .refine((v) => academicRegions.some((r) => r.name === v))
      .optional(),
    school: z.string().min(1).max(120).optional(),
    major: z.string().trim().min(1).max(200).optional(),
    period: z.enum(['1', '7', '30', '90']).optional(),
    from: date.optional(),
    to: date.optional(),
  })
  .refine(
    (v) => (!v.from && !v.to) || (!!v.from && !!v.to && v.from <= v.to && !v.period),
    'Khoảng ngày không hợp lệ.',
  );

type Education = {
  schoolId?: string | null;
  region?: string | null;
  customSchool?: string | null;
  majorId?: string | null;
  customMajor?: string | null;
};
const majorName = (u: Education) =>
  listMajors(u.schoolId).find((m) => m.id === u.majorId)?.name || u.customMajor?.trim();

// Group education choices only. Do not send individual account records to the picker.
export async function filterOptions() {
  const { rows, resolve } = directory();
  const choices = await models.users.aggregate<{ _id: Education }>([
    {
      $group: {
        _id: {
          schoolId: '$schoolId',
          customSchool: '$customSchool',
          region: '$region',
          majorId: '$majorId',
          customMajor: '$customMajor',
        },
      },
    },
  ]);
  const majors = new Map<string, Set<string>>();
  for (const { _id: u } of choices) {
    const id = resolve(u).id;
    const name = majorName(u);
    if (name) {
      const set = majors.get(id) ?? new Set<string>();
      set.add(name);
      majors.set(id, set);
    }
  }
  return [...rows.values()].map(({ id, name, region }) => ({ id, name, region, majors: [...(majors.get(id) ?? [])] }));
}

export async function adminScope(raw: unknown) {
  const { region, school, major, period, from, to } = query.parse(raw);
  const midnight = (s: string) => new Date(s + 'T00:00:00+07:00');
  const today = midnight(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()));
  const end = new Date(today.getTime() + day);
  const range =
    from && to
      ? { $gte: midnight(from), $lt: new Date(midnight(to).getTime() + day) }
      : period
        ? { $gte: new Date(end.getTime() - Number(period) * day), $lt: end }
        : undefined;
  let ids: string[] | undefined;
  if (region || school || major) {
    const { resolve, rows } = directory();
    const people = await models.users
      .find(school && rows.has(school) ? { schoolId: school } : {})
      .select('schoolId region customSchool majorId customMajor')
      .lean();
    ids = people
      .filter((u) => {
        const r = resolve(u);
        return (!region || r.region === region) && (!school || r.id === school) && (!major || majorName(u) === major);
      })
      .map((u) => String(u._id));
  }
  const users = { ...(ids && { _id: { $in: ids } }), ...(range && { createdAt: range }) };
  const reports = { ...(ids && { user: { $in: ids } }), ...(range && { createdAt: range }) };
  const posts = {
    ...(ids && { owner: { $in: ids } }),
    ...(range && {
      $expr: {
        $and: [
          { $gte: [{ $ifNull: ['$submittedAt', '$createdAt'] }, range.$gte] },
          { $lt: [{ $ifNull: ['$submittedAt', '$createdAt'] }, range.$lt] },
        ],
      },
    }),
  };
  return { users, posts, reports, ids, range, end };
}

// Show a maximum of seven equal-length intervals even for long custom ranges.
export async function activity({ ids, range, end }: Awaited<ReturnType<typeof adminScope>>) {
  const window = range ?? { $gte: new Date(end.getTime() - 7 * day), $lt: end };
  const length = (window.$lt.getTime() - window.$gte.getTime()) / day;
  const step = Math.ceil(length / 7);
  const group = (field: string) => ({
    $group: { _id: { $floor: { $divide: [{ $subtract: ['$' + field, window.$gte] }, step * day] } }, n: { $sum: 1 } },
  });
  const [members, posts] = await Promise.all([
    models.users.aggregate([
      { $match: { createdAt: window, ...(ids && { _id: { $in: ids.map((id) => new Types.ObjectId(id)) } }) } },
      group('createdAt'),
    ]),
    models.docs.aggregate([
      { $match: { approvedAt: window, ...(ids && { owner: { $in: ids } }) } },
      group('approvedAt'),
    ]),
  ]);
  const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const label = (offset: number) => fmt.format(new Date(window.$gte.getTime() + offset * day));
  return Array.from({ length: Math.ceil(length / step) }, (_, i) => ({
    date: label(i * step),
    until: label(Math.min((i + 1) * step, length) - 1),
    members: members.find((r) => r._id === i)?.n ?? 0,
    posts: posts.find((r) => r._id === i)?.n ?? 0,
  }));
}
