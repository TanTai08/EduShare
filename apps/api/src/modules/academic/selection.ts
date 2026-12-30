// Kiểm tra và chuẩn hóa lựa chọn trường, ngành của sinh viên.
import { z } from 'zod';
import { academicRegions, customSchoolId, type EducationSelection } from '../../../../../packages/contracts/index.js';
import { fail } from '../../middlewares/errors.js';
import { text } from '../../validation.js';
import { findSchool, listMajors } from './catalog.js';

export const educationFields = {
  schoolId: text(120),
  region: text(100).optional(),
  customSchool: text(120).optional(),
  customMajor: text(120).optional(),
  majorId: text(120).optional(),
  specializationId: text(120).optional(),
};
export const educationSchema = z.object(educationFields);

export function validateEducation(input: EducationSelection) {
  if (input.schoolId === customSchoolId) {
    const region = academicRegions.find(item => item.id === input.region || item.name === input.region);
    if (!region || !input.customSchool || !input.customMajor) return fail(400, 'Vui lòng chọn khu vực và nhập tên trường, ngành học.');
    return { schoolId: customSchoolId, region: region.name, customSchool: input.customSchool, customMajor: input.customMajor,
      majorId: undefined, specializationId: undefined };
  }
  const school = findSchool(input.schoolId) || fail(400, 'Trường không hợp lệ');
  if (input.region && !academicRegions.some(item => item.name === school.region && [item.id, item.name].includes(input.region!))) {
    return fail(400, 'Trường không thuộc khu vực đã chọn.');
  }
  const majors = listMajors(input.schoolId);
  const major = majors.find(item => item.id === input.majorId);
  if (!input.majorId && majors.length && !input.customMajor) fail(400, 'Vui lòng chọn hoặc nhập ngành học.');
  if (input.majorId && !major) fail(400, 'Ngành học không thuộc trường đã chọn.');
  if (input.specializationId && !major?.specializations.some(item => item.id === input.specializationId)) {
    fail(400, 'Chuyên ngành không thuộc ngành đã chọn.');
  }
  return { schoolId: input.schoolId, region: school.region, majorId: input.majorId, specializationId: input.specializationId,
    customSchool: undefined, customMajor: major ? undefined : input.customMajor };
}
