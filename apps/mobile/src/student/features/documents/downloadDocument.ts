// Tải và lưu tài liệu trên thiết bị của sinh viên.
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { documentFileTypes, type DocumentFileFormat } from '../../../../../../packages/contracts';

export async function downloadDocument(url: string, filename: string, id: string, format: DocumentFileFormat, fromApi: boolean) {
  if (Platform.OS === 'web') {
    const anchor = document.createElement('a');
    let blobUrl: string | undefined;
    if (fromApi) {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Chưa tải được tệp tài liệu.');
      blobUrl = URL.createObjectURL(await response.blob());
    } else {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
    anchor.href = blobUrl || url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    if (blobUrl) setTimeout(URL.revokeObjectURL, 30_000, blobUrl);
    return;
  }

  const directory = new Directory(Paths.document, 'tai-lieu', id);
  directory.create({ intermediates: true, idempotent: true });
  const target = new File(directory, filename);
  const downloaded = await File.downloadFileAsync(url, target, { idempotent: true });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(downloaded.uri, { dialogTitle: 'Lưu ' + filename, mimeType: documentFileTypes[format] });
  }
}
