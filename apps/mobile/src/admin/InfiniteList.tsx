// Tải thêm dữ liệu khi cuộn danh sách quản trị.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View, useWindowDimensions } from 'react-native';
import type { Api, Page } from './models';
import type { Resource } from './screenParts';
import { Action, colors } from './ui';

export const ListScroll = createContext<Set<() => void> | null>(null);

type Tail = { loading: boolean; retry: boolean; next: () => void };
export type Feed<T> = Resource<T> & { tail?: Tail };

export function useFeed<T extends Page<{ id: string }>>(
  api: Api, path: string, version: number, pollWhile?: (data: T) => boolean,
): Feed<T> {
  const key = path + '\n' + version;
  const [result, setResult] = useState<Feed<T> & { key: string }>();
  useEffect(() => {
    if (!path) return;
    let active = true;
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let data: T | undefined;
    let pages = 0;
    let more = true;

    const publish = (retry = false) => {
      if (!active) return;
      setResult({ key, data, tail: more ? { loading: busy, retry, next } : undefined });
    };
    const next = () => void load(false);
    async function load(refresh: boolean) {
      if (!active || busy || (!refresh && !more)) return;
      busy = true;
      clearTimeout(timer);
      if (data && !refresh) publish();
      let failed = false;
      try {
        // Re-read loaded queue pages together when a screening job changes rank.
        const last = refresh ? pages : pages + 1;
        let merged = refresh ? undefined : data;
        for (let page = refresh ? 1 : last; page <= last; page++) {
          const batch = await api<T>(path + '&page=' + page);
          if (!active) return;
          const rows = new Map(merged?.rows.map(row => [row.id, row]));
          for (const row of batch.rows) rows.set(row.id, row);
          merged = { ...batch, rows: Array.from(rows.values()) };
          if (!batch.rows.length || rows.size >= batch.total || page === last) {
            data = merged;
            pages = page;
            more = batch.rows.length > 0 && rows.size < batch.total;
            break;
          }
        }
      } catch (error) {
        if (!active) return;
        if (!data) {
          setResult({key, error: error instanceof Error ? error.message : 'Không tải được dữ liệu.'});
          return;
        }
        failed = true;
      } finally {
        busy = false;
      }
      publish(failed);
      if (active && data && pollWhile?.(data)) timer = setTimeout(() => void load(true), 5000);
    }
    next();
    return () => { active = false; clearTimeout(timer); };
  }, [api, key, path, pollWhile]);
  return result?.key === key ? result : {};
}

// Measure each list independently, including stacked lists in school details.
export function ListEnd({ feed }: { feed: Feed<unknown> }) {
  const listeners = useContext(ListScroll);
  const anchor = useRef<React.ElementRef<typeof View>>(null);
  const {height, width} = useWindowDimensions();
  const tail = feed.tail;
  useEffect(() => {
    if (!listeners || !tail || tail.loading || tail.retry) return;
    let active = true;
    const check = () => anchor.current?.measureInWindow((_x, y, w, h) => {
      if (active && w > 0 && h > 0 && y >= 0 && y <= height + 240) tail.next();
    });
    listeners.add(check);
    const frame = requestAnimationFrame(check);
    return () => { active = false; listeners.delete(check); cancelAnimationFrame(frame); };
  }, [listeners, tail, height, width]);
  if (!tail) return null;
  if (tail.retry) return <Action label="Thử tải thêm" onPress={tail.next} />;
  return <View collapsable={false} ref={anchor} style={{minHeight: 1}}>
    {tail.loading && <ActivityIndicator accessibilityLabel="Đang tải thêm" color={colors.primary} />}
  </View>;
}
