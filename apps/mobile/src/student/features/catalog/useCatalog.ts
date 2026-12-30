// Quản lý dữ liệu và trạng thái tìm kiếm trong danh mục tài liệu.
import { useEffect, useRef, useState } from 'react';
import type { DiscoveryFilters, Listing, PublishedListingType, SessionUser, listingCategories } from '../../../../../../packages/contracts';
import type { Api } from '../../../services/api';
import type { Page } from '../../models';
import type { Collection } from './CollectionRows';
import { initialDiscoveryFilters } from './DiscoveryFilters';

export function useCatalog(api: Api, page: Page, me: SessionUser | null, open: (page: Page) => void) {
  const catalog = useRef({ path: '', offset: 0, loading: false, y: 0 });
  const [more, setMore] = useState<'ready'|'loading'|'end'|'error'>('end');
  async function loadMore() {
    const cursor = catalog.current;
    if (!cursor.path || cursor.loading || more === 'end') return;
    cursor.loading = true;
    setMore('loading');
    try {
      const rows = await api<Listing[]>(cursor.path + '&limit=24&offset=' + cursor.offset);
      if (catalog.current !== cursor) return;
      cursor.offset += rows.length;
      setItems(previous => {
        const seen = new Set(previous.map(d => d.id));
        return [...previous, ...rows.filter(d => !seen.has(d.id))];
      });
      setMore(rows.length < 24 ? 'end' : 'ready');
    } catch {
      if (catalog.current === cursor) setMore('error');
    } finally { cursor.loading = false; }
  }
  const [items, setItems] = useState<Listing[]>([]);
  const [newest, setNewest] = useState<Listing[]>([]);
  const [discovery, setDiscovery] = useState<DiscoveryFilters>(initialDiscoveryFilters);
  const [latestOnly, setLatestOnly] = useState(false);
  const [collection, setCollection] = useState<Collection>();
  const latestPage = page === 'collection' && collection?.title === 'Tài liệu mới';
  const catalogPage = page === 'home' || latestPage;
  function openCollection(list: Collection) {
    setCollection(list);
    if (list.title === 'Tài liệu mới') {
      catalog.current.y = 0;
      setCatalogState('loading');
    }
    open('collection');
  }
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('Đà Nẵng');
  const [scope, setScope] = useState<'national' | 'local'>('national');
  const [regionQuery, setRegionQuery] = useState('');
  const [featuredType, setFeaturedType] = useState<PublishedListingType | ''>('');
  const [filter, setFilter] = useState<PublishedListingType | ''>('');
  const [category, setCategory] = useState<typeof listingCategories[number] | ''>('');
  useEffect(() => {
    if (!catalogPage || me?.role === 'admin') return;
    let alive = true;
    const requestedSort = latestOnly || latestPage ? 'recent' : discovery.sort;
    const params = new URLSearchParams({
      preview: '1', region, scope: scope === 'national' ? 'network' : 'local', sort: requestedSort,
    });
    const keyword = q.trim();
    if (keyword) params.set('q', keyword);
    if (filter) params.set('type', filter);
    if (category) params.set('category', category);
    if (discovery.school) params.set('school', discovery.school);
    if (discovery.schoolRegion) params.set('schoolRegion', discovery.schoolRegion);
    if (me?.schoolId) params.set('viewerSchool', me.schoolId);
    const showNewest = !keyword && !filter && !category && !discovery.schoolRegion && !latestOnly && !latestPage;
    const featured = showNewest && featuredType;
    if (featured) params.set('type', featured);
    const path = '/documents?' + params.toString();
    if (catalog.current.path === path && catalog.current.offset && catalog.current.y > 0) return;
    const cursor = catalog.current = { path, offset: 0, loading: false, y: 0 };
    setCatalogState('loading');
    setMore('end');
    const timeout = setTimeout(() => {
      const results = api<Listing[]>(path + '&limit=24');
      const mostRecent = new URLSearchParams(params);
      mostRecent.set('sort', 'recent');
      if (featured) mostRecent.delete('type');
      const recentResults = !showNewest ? Promise.resolve([]) : requestedSort === 'recent' && !featured ? results :
        api<Listing[]>('/documents?' + mostRecent.toString() + '&limit=8').catch(() => []);
      void Promise.all([results, recentResults]).then(([rows, recent]) => {
        if (alive) { cursor.offset = rows.length; setMore(rows.length < 24 ? 'end' : 'ready'); setItems(rows); setNewest(recent.slice(0, 8)); setCatalogState('ready'); }
      }).catch(() => { if (alive) { setItems([]); setNewest([]); setCatalogState('error'); } });
    }, keyword ? 230 : 0);
    return () => { alive = false; clearTimeout(timeout); };
  }, [page, region, scope, filter, featuredType, category, catalogRefresh, me?.role, me?.schoolId, api, q, discovery, latestOnly, latestPage, catalogPage]);
  return {
    catalog, catalogPage, catalogState, setCatalogRefresh, more, loadMore, items, newest,
    collection, setCollection, openCollection, latestOnly, setLatestOnly, latestPage,
    discovery, setDiscovery, q, setQ, region, setRegion, scope, setScope, regionQuery, setRegionQuery,
    featuredType, setFeaturedType, filter, setFilter, category, setCategory,
  };
}
