// Đọc tệp tài liệu được chọn để chuẩn bị đăng bài.
import { documentFileFormat, hasPdfHeader, pdfHeaderSearchBytes, pdfUploadMaxBase64, pdfUploadMaxBytes, pdfUploadMaxMb } from '../../../../../../packages/contracts';
import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import type { DocumentPickerAsset } from 'expo-document-picker';

export async function readDocumentFile(picked: DocumentPickerAsset) {
  const web = Platform.OS === 'web';
  const format = documentFileFormat(picked.name);
  try {
    if (!format) throw new Error('Chọn tệp .pdf, .doc hoặc .docx.');
    if ((picked.size ?? 0) > pdfUploadMaxBytes) throw new Error(`Tệp vượt quá ${pdfUploadMaxMb} MB.`);
    const invalidFile = () => new Error('Tệp không có nội dung đúng định dạng ' + format.toUpperCase() + '.');
    const validHeader = (bytes: Uint8Array) => format === 'pdf' ? hasPdfHeader(bytes)
      : (format === 'doc' ? [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] : [0x50, 0x4b, 0x03, 0x04])
        .every((value, index) => bytes[index] === value);
    let encoded: string;
    if (web) {
      const file = picked.file;
      if (!file) throw new Error('Không đọc được tệp. Hãy chọn lại tệp.');
      if (file.size > pdfUploadMaxBytes) throw new Error(`Tệp vượt quá ${pdfUploadMaxMb} MB.`);
      if (!validHeader(new Uint8Array(await file.slice(0, pdfHeaderSearchBytes).arrayBuffer()))) throw invalidFile();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        const fail = () => reject(new Error('Không đọc được tệp. Hãy chọn lại tệp.'));
        reader.onerror = fail;
        reader.onabort = fail;
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : fail();
        reader.readAsDataURL(file);
      });
      encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
    } else {
      const file = new File(picked.uri);
      const size = file.size;
      if (size > pdfUploadMaxBytes) throw new Error(`Tệp vượt quá ${pdfUploadMaxMb} MB.`);
      if (!size) throw invalidFile();
      const handle = file.open();
      try {
        if (!validHeader(await handle.readBytes(Math.min(size, pdfHeaderSearchBytes)))) throw invalidFile();
      } finally {
        handle.close();
      }
      encoded = await file.base64();
    }
    const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
    if (encoded.length > pdfUploadMaxBase64 || Math.floor(encoded.length * 3 / 4) - padding > pdfUploadMaxBytes) throw new Error(`Tệp vượt quá ${pdfUploadMaxMb} MB.`);
    return encoded;
  } finally {
    if (web && picked.uri.startsWith('blob:')) URL.revokeObjectURL(picked.uri);
  }
}
