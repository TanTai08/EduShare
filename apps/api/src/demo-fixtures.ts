// Tạo mã định danh, dữ liệu cộng đồng và tệp PDF phục vụ kiểm thử.
import { createHash } from 'node:crypto';
import { Types } from 'mongoose';

export const demoId = (key: string, namespace = 'edushare-demo:v1:') => new Types.ObjectId(createHash('sha256').update(namespace + key).digest('hex').slice(0, 24));
export const communityDemoId = (key: string, index: number) =>
  demoId(key + ':' + index, 'edushare-community-demo:v1:');
export const communityDemoNumber = (index: number) => String(index + 1).padStart(3, '0');

// Keep the existing fixture IDs and document mix when adding a region.
export const communityDemoRegions = [
  { name: 'Đà Nẵng', start: 0, size: 50, offset: 0, schools: ['vku', 'dut'] },
  { name: 'Huế', start: 50, size: 50, offset: 2, schools: ['husc', 'hueedu'] },
  { name: 'Hà Nội', start: 100, size: 25, offset: 0, schools: [] },
  { name: 'TP. Hồ Chí Minh', start: 125, size: 25, offset: 0, schools: [] },
];

export function samplePdf(topic?: string) {
  const pdfTopic = topic?.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, letter => letter === 'đ' ? 'd' : 'D');
  const heading = pdfTopic ? 'EduShare - ' + pdfTopic : 'EduShare - De on tap mau';
  const contents = pdfTopic && !pdfTopic.includes('Xac suat')
    ? '(1. Liet ke kien thuc nen tang cua mon hoc.) Tj 0 -24 Td (2. Lam mot bai tap van dung va giai thich ket qua.)'
    : '(1. Tinh ky vong va phuong sai cua bien ngau nhien.) Tj 0 -24 Td (2. Neu vi du ve phan phoi nhi thuc.)';
  const stream = 'BT /F1 22 Tf 48 748 Td (' + heading + ') Tj /F1 12 Tf 0 -36 Td ' + contents + ' Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = file.length;
    file += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
    return offset;
  });
  const start = file.length;
  file += 'xref\n0 6\n0000000000 65535 f \n' + offsets.map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.from(file + 'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n' + start + '\n%%EOF\n');
}
