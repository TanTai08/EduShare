// Tải và cập nhật lịch sử giao dịch của sinh viên.
import { useState } from 'react';
import type { Deal } from '../../models';
import type { Api } from '../../../services/api';

export function useDealHistory(api: Api, token: string, currentToken: { current: string },
  busy: boolean, run: (task: () => Promise<void>) => Promise<void>) {
  const [recentDeals, setDeals] = useState<Deal[]>([]);
  const [olderDeals, setOlderDeals] = useState<Deal[]>([]);
  const [endHistory, setEndHistory] = useState(false);
  const recentIds = new Set(recentDeals.map(row => row._id));
  const deals = [...recentDeals, ...olderDeals.filter(row => !recentIds.has(row._id))];
  const closedDeals = deals.filter(row => row.status === 'completed' || row.status === 'cancelled');
  function loadOlderDeals() {
    const cursor = closedDeals[closedDeals.length - 1]?._id;
    if (!cursor || busy) return;
    void run(async () => {
      const rows = await api<Deal[]>('/deals?before=' + cursor);
      if (currentToken.current !== token) return;
      setOlderDeals(current => [...new Map([...current, ...rows].map(row => [row._id, row])).values()]);
      setEndHistory(rows.length < 75);
    });
  }
  return { deals, closedDeals, endHistory, loadOlderDeals, setDeals, setOlderDeals, setEndHistory };
}
