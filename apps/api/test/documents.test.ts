import assert from 'node:assert/strict';
import test from 'node:test';
import { pdfApprovalPoints } from '../../../packages/contracts/index.js';
import { pdfPageFingerprint } from '../src/modules/documents/approval-reward.js';
import { listing } from '../src/modules/documents/validation.js';

const textbook = {
  title: 'Giáo trình', subject: 'Lập trình WEB', category: 'Công nghệ thông tin',
  description: 'Giáo trình bản in có ghi chú.', type: 'sale', price: 25_000,
};

test('publishing with a blank description identifies the field in Vietnamese', () => {
  const result = listing.safeParse({ ...textbook, description: '   ' });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.deepEqual(result.error.issues.map(({ path, message }) => ({ path, message })), [
      { path: ['description'], message: 'Vui lòng điền mô tả.' },
    ]);
  }
  assert.equal(listing.parse(textbook).price, 25_000);
});

test('free documents accept an uploaded PDF or an HTTPS link', () => {
  const digital = { ...textbook, type: 'digital', price: 0 };
  const pdf = Buffer.from('%PDF-1.4\n').toString('base64');
  assert.equal(listing.parse({ ...digital, pdf }).pdf, pdf);
  assert.equal(listing.parse({ ...digital, fileUrl: ' https://example.com/notes.pdf ' }).fileUrl, 'https://example.com/notes.pdf');
  assert.equal(listing.safeParse(digital).success, false);
  assert.equal(listing.safeParse({ ...digital, fileUrl: 'http://example.com/notes.pdf' }).success, false);
  assert.equal(listing.safeParse({ ...textbook, pdf }).success, false);
});

test('PDF category is automatic and old print categories map to the two print choices', () => {
  assert.equal(listing.parse({ ...textbook, category: 'Giáo trình' }).category, 'Sách & giáo trình');
  assert.equal(listing.parse({ ...textbook, type: 'points', price: 10, category: 'Slide bản in' }).category, 'Tài liệu photo');
  assert.equal(listing.parse({ ...textbook, type: 'digital', price: 0, fileUrl: 'https://example.com/notes.pdf' }).category, 'File PDF');
});

test('photo listings let students set the selling price or give the material away', () => {
  const photo = { ...textbook, category: 'Tài liệu photo' };
  for (const price of [8_000, 17_300]) {
    assert.equal(listing.parse({ ...photo, price }).price, price);
  }
  assert.equal(listing.parse({ ...photo, type: 'gift', price: 0 }).category, 'Tài liệu photo');
  assert.equal(listing.safeParse({ ...photo, type: 'gift', price: 8_000 }).success, false);
  assert.equal(listing.safeParse({ ...photo, type: 'barter', price: 0 }).success, false);
});

test('textbook listings support a 1-to-1 swap and accept independently set exchange points', () => {
  const book = { ...textbook, category: 'Sách & giáo trình' };
  assert.equal(listing.parse({ ...book, type: 'barter', price: 0 }).type, 'barter');
  assert.equal(listing.parse({ ...book, type: 'points', price: 15 }).price, 15);
  assert.equal(listing.safeParse({ ...book, type: 'gift', price: 0 }).success, false);
});

test('point prices respect the range for each physical category', () => {
  for (const [category, min, max] of [['Tài liệu photo', 5, 15], ['Sách & giáo trình', 15, 35]] as const) {
    const exchange = { ...textbook, category, type: 'points' };
    for (const price of [min, max]) assert.equal(listing.safeParse({ ...exchange, price }).success, true);
    for (const price of [min - 1, max + 1]) assert.equal(listing.safeParse({ ...exchange, price }).success, false);
  }
});

test('PDF rewards increase at 5 and 15 eligible pages', () => {
  assert.deepEqual([0, 1, 4, 5, 14, 15, 150].map(pdfApprovalPoints), [0, 2, 2, 3, 3, 5, 5]);
  const body = 'Nội dung hướng dẫn giải bài tập thực hành và cách kiểm tra kết quả';
  assert.equal(pdfPageFingerprint('Bìa Tài liệu 1'), undefined);
  assert.equal(pdfPageFingerprint(body + '\n12'), pdfPageFingerprint(body.toUpperCase() + '\n31'));
});
