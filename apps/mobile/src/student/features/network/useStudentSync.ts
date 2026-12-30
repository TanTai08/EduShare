// Đồng bộ dữ liệu giữa các màn hình sinh viên và máy chủ.
import { useEffect, useRef } from 'react';
import type { Api } from '../../../services/api';
import type { Conversation, Deal, Message, Page } from '../../models';
import { useUnread } from '../account/Unread';
import { useRealtime } from './useRealtime';
import { coalesce, pollingDelay } from './syncPolicy';

type Options = {
  api: Api;
  token: string;
  viewer?: string;
  page: Page;
  peer: string;
  messages: Message[];
  chatRetry: number;
  mergeMessages: (rows: Message[]) => void;
  setChatState: (state: 'ready' | 'error') => void;
  setContacts: (rows: Conversation[]) => void;
  setDeals: (rows: Deal[]) => void;
};

export function useStudentSync(options: Options) {
  const { api, token, viewer, page, peer, messages, chatRetry, setChatState, setContacts, setDeals } = options;
  const merge = useRef(options.mergeMessages);
  merge.current = options.mergeMessages;
  const listener = useRef<(event: 'chat:changed' | 'deal:changed') => void>(() => {});
  const connected = useRealtime(token, event => listener.current(event));
  const unread = useUnread(api, viewer, page, peer, messages, connected);
  const { active, refresh } = unread;

  useEffect(() => {
    if (!token || !viewer || !active) return;
    let alive = true;
    const chat = page === 'chat';
    const inbox = page === 'inbox';
    const watchDeals = ['deals', 'notifications', 'dealProgress', 'handoff', 'review'].includes(page);
    const refreshMessages = coalesce(async () => {
      if (!alive || !chat) return;
      try {
        const rows = await api<Message[]>('/chat/' + peer);
        if (alive) {
          merge.current(rows);
          setChatState('ready');
        }
      } catch {
        if (alive) setChatState('error');
      }
    });
    const refreshContacts = coalesce(async () => {
      if (!alive || !(chat || inbox)) return;
      await api<Conversation[]>('/chat').then(rows => { if (alive) setContacts(rows); }).catch(() => {});
    });
    const refreshDeals = coalesce(async () => {
      if (!alive) return;
      await api<Deal[]>('/deals').then(rows => { if (alive) setDeals(rows); }).catch(() => {});
    });

    listener.current = event => {
      refresh();
      if (event === 'chat:changed') {
        void refreshMessages();
        void refreshContacts();
      } else void refreshDeals();
    };
    // Reconcile missed events on foreground, reconnect and screen changes.
    void refreshMessages();
    void refreshContacts();
    if (watchDeals || chat) void refreshDeals();
    const timers: ReturnType<typeof setInterval>[] = [];
    if (chat || inbox) timers.push(setInterval(chat ? refreshMessages : refreshContacts, pollingDelay(connected, 'chat')));
    if (watchDeals) timers.push(setInterval(refreshDeals, pollingDelay(connected, 'deals')));
    return () => {
      alive = false;
      listener.current = () => {};
      timers.forEach(timer => clearInterval(timer));
    };
  }, [token, viewer, active, page, peer, chatRetry, api, connected, refresh, setChatState, setContacts, setDeals]);
  return unread;
}
