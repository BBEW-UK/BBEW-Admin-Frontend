'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';

import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable } from '@/components/ui/DataTable';
import { KpiGrid } from '@/components/ui/KpiCards';
import { ListToolbar, SelectionBar } from '@/components/ui/ListToolbar';
import { Pagination } from '@/components/ui/Pagination';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { Tabs } from '@/components/ui/Tabs';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { usePages } from '@/lib/hooks/usePages';
import { useResource } from '@/lib/hooks/useResource';

/**
 * A list screen from the designs: title, KPI row, optional insight panels, status tabs
 * with counts, search and filters, bulk selection, the data table and numbered pages (10
 * rows each; a selection can span pages).
 *
 * Each status screen of a design set (e.g. "Pending orders") is a tab here; `?tab=VALUE`
 * opens a tab directly, so the sidebar and dashboard can link to it. Pages render this
 * inside <Suspense> because it reads the search params (Cache Components).
 *
 * @param {{
 *   id: string,                      // used for tab/panel ids
 *   eyebrow?: string, back?: { href: string, label: string }, title: string, description?: string, actions?: React.ReactNode,
 *   kpis?: { label: string, cards: any[], load: () => Promise<any>, initialCount?: number, columns?: 4 | 6 },
 *   insights?: React.ReactNode,      // charts between the KPI row and the list
 *   tabs?: Array<{ value: string, label: string }>, tabLabel?: string,
 *   load: (query: { tab: string, q: string, filters: Record<string, string> }) => Promise<any[]>,
 *   counts?: (query: { q: string, filters: Record<string, string> }) => Promise<Record<string, number>>,
 *   searchPlaceholder: string,
 *   filters?: Array<{ key: string, label: string, options: Array<{ value: string, label: string }> }>,
 *   columns: any[], rowHref?: (row: any) => string, onRowOpen?: (row: any) => void, caption: string,
 *   empty?: { title: string, description?: string },
 *   bulkActions?: (rows: any[], clear: () => void, reload: () => void) => React.ReactNode,
 *   toolbarEnd?: React.ReactNode,
 *   cardColumns?: 2 | 3,             // see DataTable
 *   reloadKey?: number,              // bump to refetch after a change made elsewhere on the screen
 * }} props
 */
export function ListScreen({
  id,
  eyebrow,
  back,
  title,
  description,
  actions,
  kpis,
  insights,
  tabs,
  tabLabel = 'Status',
  load,
  counts,
  searchPlaceholder,
  filters = [],
  columns,
  rowHref,
  onRowOpen,
  caption,
  empty,
  bulkActions,
  toolbarEnd,
  cardColumns,
  reloadKey = 0,
}) {
  const params = useSearchParams();
  const router = useRouter();
  const initialTab = params.get('tab');
  const validTab = tabs?.some((t) => t.value === initialTab) ? initialTab : 'ALL';
  const [tab, setTabState] = useState(validTab);
  // ?q= pre-fills the search (links such as "open invoice INV-2026-0842").
  const [search, setSearch] = useState(() => params.get('q') ?? '');
  const [filterValues, setFilterValues] = useState(() => Object.fromEntries(filters.map((f) => [f.key, 'ALL'])));
  const [selected, setSelected] = useState(() => new Set());
  const q = useDebouncedValue(search, 250);
  const filtersKey = JSON.stringify(filterValues);

  // A link to another tab of this screen (sidebar, dashboard) changes ?tab= without remounting.
  const [lastParamTab, setLastParamTab] = useState(validTab);
  if (validTab !== lastParamTab) {
    setLastParamTab(validTab);
    setTabState(validTab);
  }

  // So does a link with another ?q=, or back to the whole list.
  const paramSearch = params.get('q') ?? '';
  const [lastParamSearch, setLastParamSearch] = useState(paramSearch);
  if (paramSearch !== lastParamSearch) {
    setLastParamSearch(paramSearch);
    setSearch(paramSearch);
  }

  // Transient selection resets when the route is hidden (Activity).
  useLayoutEffect(() => () => setSelected(new Set()), []);

  const list = useResource(() => load({ tab, q, filters: JSON.parse(filtersKey) }), [tab, q, filtersKey, reloadKey]);
  const tabCounts = useResource(() => (counts ? counts({ q, filters: JSON.parse(filtersKey) }) : Promise.resolve(null)), [q, filtersKey, reloadKey]);
  const summary = useResource(() => (kpis ? kpis.load() : Promise.resolve(null)), [reloadKey]);

  const setTab = useCallback(
    (value) => {
      setTabState(value);
      setSelected(new Set());
      const next = new URLSearchParams(params.toString());
      if (value === 'ALL') next.delete('tab');
      else next.set('tab', value);
      const query = next.toString();
      router.replace(query ? `?${query}` : '?', { scroll: false });
    },
    [params, router],
  );

  const tabItems = useMemo(
    () => (tabs ? [{ value: 'ALL', label: 'All' }, ...tabs].map((t) => ({ ...t, count: tabCounts.data?.[t.value] })) : null),
    [tabs, tabCounts.data],
  );
  const tabIndex = tabItems ? tabItems.findIndex((t) => t.value === tab) : 0;
  const { rows, pagination } = usePages(list.data, { resetKey: `${tab}|${q}|${filtersKey}` });
  const selectedRows = (list.data ?? []).filter((row) => selected.has(row.id));
  const clearSelection = () => setSelected(new Set());

  return (
    <>
      <PageHeader eyebrow={eyebrow} back={back} title={title} description={description} actions={actions} />

      {kpis && (
        <KpiGrid
          label={kpis.label}
          cards={kpis.cards}
          data={summary.data}
          error={summary.error}
          onRetry={summary.reload}
          initialCount={kpis.initialCount}
          columns={kpis.columns}
        />
      )}

      {insights}

      {tabItems && (
        <Tabs
          tabs={tabItems}
          value={tab}
          onChange={setTab}
          variant="underline"
          ariaLabel={tabLabel}
          idBase={id}
          fullWidth
          className="mb-4"
        />
      )}

      <ListToolbar
        search={search}
        onSearch={setSearch}
        placeholder={searchPlaceholder}
        filters={filters.map((f) => ({
          ...f,
          value: filterValues[f.key],
          onChange: (value) => setFilterValues((v) => ({ ...v, [f.key]: value })),
        }))}
        onClear={() => {
          setSearch('');
          setFilterValues(Object.fromEntries(filters.map((f) => [f.key, 'ALL'])));
        }}
        end={toolbarEnd}
      />

      {bulkActions && (
        <SelectionBar count={selected.size} onClear={clearSelection}>
          {bulkActions(selectedRows, clearSelection, () => {
            list.reload();
            tabCounts.reload();
            summary.reload();
          })}
        </SelectionBar>
      )}

      <SlidePanels index={tabIndex} panelKey={tab} id={`${id}-panel`} labelledBy={tabItems ? `${id}-tab-${tab}` : undefined}>
        <DataTable
          columns={columns}
          rows={rows}
          loading={list.loading && !list.data}
          error={list.error}
          onRetry={list.reload}
          rowHref={rowHref}
          onRowOpen={onRowOpen}
          caption={caption}
          cardColumns={cardColumns}
          empty={empty ?? { title: 'Nothing matches', description: search ? 'Try another search or clear the filters.' : 'Records will appear here.' }}
          selectable={Boolean(bulkActions)}
          selected={selected}
          onSelectedChange={setSelected}
        />
        {!list.error && <Pagination {...pagination} label={caption} controls={`${id}-panel`} />}
      </SlidePanels>
    </>
  );
}
