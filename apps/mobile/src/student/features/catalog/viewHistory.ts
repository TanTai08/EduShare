// Theo dõi các tài liệu sinh viên đã xem gần đây.
import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (user?: string) => 'edushare:viewed:' + (user || 'guest');
let pending = Promise.resolve();

async function read(user?: string): Promise<string[]> {
  const stored = JSON.parse(await AsyncStorage.getItem(key(user)) || '[]');
  return Array.isArray(stored) ? stored.filter(id => typeof id === 'string').slice(0, 12) : [];
}

// Serialize taps so a quick return to home also sees the last document.
export function rememberView(user: string | undefined, id: string) {
  pending = pending.then(async () => {
    const previous = await read(user);
    await AsyncStorage.setItem(key(user), JSON.stringify([id, ...previous.filter(value => value !== id)].slice(0, 12)));
  }).catch(() => {});
}

export async function viewedIds(user?: string) {
  await pending;
  return read(user);
}
