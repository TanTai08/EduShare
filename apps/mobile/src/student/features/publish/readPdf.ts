import { hasPdfHeader, pdfHeaderSearchBytes, pdfUploadMaxBase64, pdfUploadMaxBytes, pdfUploadMaxMb } from '../../../../../../packages/contracts';
import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import type { DocumentPickerAsset } from 'expo-document-picker';

export async function readPickedPdf(picked: DocumentPickerAsset) {
  const web = Platform.OS === 'web';
  try {
    if ((picked.size ?? 0) > pdfUploadMaxBytes) throw new Error(`Tệp PDF vượt quá ${pdfUploadMaxMb} MB.`);
    const invalidPdf = () => new Error('Không tìm thấy định dạng PDF trong tệp. Hãy mở tệp và xuất lại dưới dạng PDF.');
    let pdf: string;
    if (web) {
      const file = picked.file;
      if (!file) throw new Error('Không đọc được tệp PDF. Hãy chọn lại tệp.');
      if (file.size > pdfUploadMaxBytes) throw new Error(`Tệp PDF vượt quá ${pdfUploadMaxMb} MB.`);
      if (!hasPdfHeader(new Uint8Array(await file.slice(0, pdfHeaderSearchBytes).arrayBuffer()))) throw invalidPdf();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        const fail = () => reject(new Error('Không đọc được tệp PDF. Hãy chọn lại tệp.'));
        reader.onerror = fail;
        reader.onabort = fail;
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : fail();
        reader.readAsDataURL(file);
      });
      pdf = dataUrl.slice(dataUrl.indexOf(',') + 1);
    } else {
      const file = new File(picked.uri);
      const size = file.size;
      if (size > pdfUploadMaxBytes) throw new Error(`Tệp PDF vượt quá ${pdfUploadMaxMb} MB.`);
      if (!size) throw invalidPdf();
      const handle = file.open();
      try {
        if (!hasPdfHeader(await handle.readBytes(Math.min(size, pdfHeaderSearchBytes)))) throw invalidPdf();
      } finally {
        handle.close();
      }
      pdf = await file.base64();
    }
    const padding = pdf.endsWith('==') ? 2 : pdf.endsWith('=') ? 1 : 0;
    if (pdf.length > pdfUploadMaxBase64 || Math.floor(pdf.length * 3 / 4) - padding > pdfUploadMaxBytes) throw new Error(`Tệp PDF vượt quá ${pdfUploadMaxMb} MB.`);
    return pdf;
  } finally {
    if (web && picked.uri.startsWith('blob:')) URL.revokeObjectURL(picked.uri);
  }
}
