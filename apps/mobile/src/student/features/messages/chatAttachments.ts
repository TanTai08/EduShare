// Chọn và chuẩn bị ảnh hoặc tệp gửi kèm tin nhắn.
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { chatAttachmentMaxBytes, type ChatAttachment } from '../../../../../../packages/contracts';
import { endpoint } from '../../../services/api';

export type ChatDraftAttachment = { kind: ChatAttachment['kind']; name: string; base64: string; previewUri?: string };
export type ChatPicker = 'camera' | 'image' | 'file';

function checkSize(size: number) {
  if (size > chatAttachmentMaxBytes) throw new Error('Tệp chat vượt quá 5 MB.');
}

async function readBase64(uri: string, blob?: Blob, size?: number) {
  if (size !== undefined) checkSize(size);
  let base64: string;
  if (Platform.OS === 'web') {
    if (!blob) throw new Error('Không đọc được tệp đính kèm.');
    checkSize(blob.size);
    base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      const fail = () => reject(new Error('Không đọc được tệp đính kèm.'));
      reader.onerror = fail;
      reader.onabort = fail;
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result.split(',')[1] ?? '') : fail();
      reader.readAsDataURL(blob);
    });
  } else {
    const file = new File(uri);
    checkSize(file.size);
    base64 = await file.base64();
  }
  if (!base64) throw new Error('Tệp đính kèm trống.');
  checkSize(base64.length / 4 * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0));
  return base64;
}

export async function pickChatAttachment(picker: ChatPicker): Promise<ChatDraftAttachment | undefined> {
  if (picker === 'file') {
    const result = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true, type: '*/*', base64: false });
    if (result.canceled) return;
    const asset = result.assets[0];
    try {
      return { kind: 'file', name: asset.name, base64: await readBase64(asset.uri, asset.file, asset.size) };
    } finally {
      if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
    }
  }
  if (picker === 'camera' && Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new Error('Hãy cấp quyền camera để chụp ảnh.');
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'], quality: 0.7,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  const result = await (picker === 'camera' ? ImagePicker.launchCameraAsync(options) : ImagePicker.launchImageLibraryAsync(options));
  if (result.canceled) return;
  const asset = result.assets[0];
  try {
    const base64 = await readBase64(asset.uri, asset.file, asset.fileSize);
    return { kind: 'image', name: asset.fileName || 'anh-chat.jpg', base64,
      previewUri: Platform.OS === 'web' ? 'data:' + (asset.mimeType || 'image/jpeg') + ';base64,' + base64 : asset.uri };
  } finally {
    if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
  }
}

export function chatAttachmentUrl(id: string) {
  return endpoint + '/chat/attachments/' + encodeURIComponent(id);
}

export async function fetchChatAttachment(id: string, token: string, signal?: AbortSignal) {
  const response = await fetch(chatAttachmentUrl(id), { headers: { Authorization: 'Bearer ' + token }, signal });
  if (!response.ok) throw new Error('Không mở được tệp đính kèm.');
  return response.blob();
}

export async function openChatAttachment(id: string, attachment: ChatAttachment, token: string) {
  if (Platform.OS === 'web') {
    const blob = await fetchChatAttachment(id, token);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = attachment.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return;
  }
  const directory = new Directory(Paths.cache, 'chat', id);
  directory.create({ idempotent: true, intermediates: true });
  const target = new File(directory, attachment.name);
  const file = await File.downloadFileAsync(chatAttachmentUrl(id), target, {
    headers: { Authorization: 'Bearer ' + token }, idempotent: true,
  });
  if (await file.canPreview()) {
    try {
      await file.preview();
      return;
    } catch {
      // A share sheet still lets the recipient save or open the file with another app.
    }
  }
  if (!await Sharing.isAvailableAsync()) throw new Error('Thiết bị chưa có ứng dụng để mở tệp này.');
  await Sharing.shareAsync(file.uri, { dialogTitle: attachment.name,
    ...(attachment.kind === 'image' && { mimeType: attachment.mime }) });
}
