'use client';

import { ChevronRight, Download, FileSpreadsheet, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/Field';
import { FileDrop } from '@/components/ui/FileDrop';
import { KpiGrid } from '@/components/ui/KpiCards';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { Pagination } from '@/components/ui/Pagination';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { useAuth } from '@/lib/auth/AuthProvider';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { formatBytes, todayStamp } from '@/lib/catalogue';
import { saveBlob } from '@/lib/download';
import { formatDate, formatDateTime, formatDayMonth, formatInteger } from '@/lib/format';
import { usePagedResource } from '@/lib/hooks/usePagedResource';
import { useCursorPages } from '@/lib/hooks/usePages';
import { useResource } from '@/lib/hooks/useResource';
import { NOT_APPLICABLE, prepareProductImport, templateHeader } from '@/lib/productSpreadsheet';
import { importsService, taxonomyService } from '@/lib/services/catalogue';
import { toCsv, writeXlsx } from '@/lib/spreadsheet';

const TABS = [
  { value: 'imports', label: 'Spreadsheet imports' },
  { value: 'searches', label: 'Searches with no results' },
];

/** Product CSV imports (staged for review) and the failed-search report. */
export function ImportsView() {
  const [tab, setTab] = useState('imports');
  const index = TABS.findIndex((t) => t.value === tab);

  return (
    <>
      <PageHeader
        title="Imports"
        description="Upload a CSV to create or update many products. Nothing changes until someone reviews and approves the rows."
      />
      <Tabs tabs={TABS} value={tab} onChange={setTab} ariaLabel="Imports" idBase="imports" className="mb-4" />
      <SlidePanels index={index} panelKey={tab} id="imports-panel" labelledBy={`imports-tab-${tab}`}>
        {tab === 'imports' ? <ImportsPanel /> : <FailedSearchesPanel />}
      </SlidePanels>
    </>
  );
}

const STATUS_FILTER = [
  { value: 'ALL', label: 'Any status' },
  { value: 'IN_REVIEW', label: 'In review' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function ImportsPanel() {
  const router = useRouter();
  const { can } = useAuth();
  const { toast } = useToast();
  const canSubmit = can(PERMISSIONS.CATALOGUE_IMPORTS_SUBMIT);
  const [status, setStatus] = useState('ALL');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [downloading, setDownloading] = useState(null);
  const imports = usePagedResource((cursor) => importsService.list({ status: status === 'ALL' ? undefined : status, cursor }), [status]);
  const pages = useCursorPages(imports, { resetKey: status });
  const stamp = (imports.items ?? []).map((j) => j.status).join();
  const kpis = useResource(() => importsService.summary(), [stamp]);

  const kpiCards = [
    { id: 'jobs', label: 'Total import jobs', value: (d) => d.jobs, caption: () => 'Spreadsheets uploaded' },
    { id: 'created', label: 'Products imported', value: (d) => d.created, caption: () => 'New products approved' },
    { id: 'updated', label: 'Products updated', value: (d) => d.updated, caption: () => 'Changes approved' },
    { id: 'failed', label: 'Failed rows', value: (d) => d.failedRows, caption: () => 'Invalid or not applied', captionTone: 'danger' },
    {
      id: 'review',
      label: 'In progress',
      value: (d) => d.inReview,
      caption: () => 'Waiting for review',
      captionTone: 'warning',
      onSelect: () => setStatus((s) => (s === 'IN_REVIEW' ? 'ALL' : 'IN_REVIEW')),
      selected: status === 'IN_REVIEW',
    },
    {
      id: 'last',
      label: 'Last import',
      value: (d) => (d.lastImportAt ? formatDayMonth(d.lastImportAt) : d.jobs === 0 ? 'None yet' : null),
      caption: (d) => (d.lastImportAt ? formatDate(d.lastImportAt) : 'Upload a spreadsheet to start'),
    },
  ];

  async function upload([file]) {
    if (!/\.(csv|xlsx)$/i.test(file.name)) {
      setUploadError('Choose an Excel workbook (.xlsx) or a CSV file.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      // The sheet's columns are matched to the current specifications before upload.
      const prepared = await prepareProductImport(file, await taxonomyService.listAttributes());
      if (prepared.rows === 0) throw new Error('The sheet has a header row but no products under it.');
      const job = await importsService.upload(prepared.file);
      const notes = [
        prepared.sheet && `Sheet “${prepared.sheet}”${prepared.headerRow > 1 ? `, headers on row ${prepared.headerRow}` : ''}.`,
        `${prepared.specColumns} specification ${prepared.specColumns === 1 ? 'column' : 'columns'} matched.`,
        prepared.notApplicable > 0 && `${formatInteger(prepared.notApplicable)} ${NOT_APPLICABLE} ${prepared.notApplicable === 1 ? 'cell clears its value' : 'cells clear their values'}.`,
        prepared.ignored.length > 0 && `Not used: ${prepared.ignored.slice(0, 5).join(', ')}${prepared.ignored.length > 5 ? ` and ${prepared.ignored.length - 5} more` : ''}.`,
      ].filter(Boolean);
      toast({
        title: `${file.name} is ready to review`,
        description: `${job.createCount} new, ${job.updateCount} updates, ${job.invalidCount} with problems. ${notes.join(' ')}`,
        tone: 'success',
      });
      router.push(`/imports/review?id=${job.id}`);
    } catch (error) {
      setUploadError(errorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  /** The template: fixed product columns, then a column per specification (by code). */
  async function template(format) {
    setDownloading(format);
    try {
      const header = await templateHeader(await importsService.template());
      const name = `bbew-product-template-${todayStamp()}`;
      if (format === 'xlsx') saveBlob(writeXlsx([header], 'Products'), `${name}.xlsx`);
      else saveBlob(new Blob([toCsv([header])], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
    } catch (error) {
      toast({ title: 'Template not downloaded', description: errorMessage(error), tone: 'danger' });
    } finally {
      setDownloading(null);
    }
  }

  return (
    <>
      <KpiGrid label="Import summary" columns={6} cards={kpiCards} data={kpis.data} error={kpis.error} onRetry={kpis.reload} />

      {canSubmit && (
        <section aria-label="Upload" className="mb-5 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5">
          <FileDrop
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            busy={uploading}
            title="Choose an Excel or CSV file, or drop it here"
            hint={`Up to 10 MB and 20,000 rows. Rows are matched to products by SKU. A blank cell leaves a value unchanged; ${NOT_APPLICABLE} removes it.`}
            onFiles={upload}
          />
          {uploadError && (
            <p role="alert" className="mt-3 rounded-md border border-danger/40 bg-danger-soft px-3 py-2.5 text-body text-fg">
              {uploadError}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-caption text-muted">
            <Button variant="secondary" size="sm" icon={Download} loading={downloading === 'xlsx'} disabled={Boolean(downloading)} onClick={() => template('xlsx')}>
              Excel template
            </Button>
            <Button variant="ghost" size="sm" icon={Download} loading={downloading === 'csv'} disabled={Boolean(downloading)} onClick={() => template('csv')}>
              CSV template
            </Button>
            <span>
              The product columns, then one column per specification, headed by its code. Add, rename or remove specifications under{' '}
              <Link href="/catalogue-setup?tab=specifications" className="text-link hover:underline">
                Catalogue setup
              </Link>
              ; the template follows.
            </span>
          </div>
        </section>
      )}

      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-section text-fg">Uploads</h2>
        <SelectField label="Status" hideLabel className="w-44" value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_FILTER} />
      </div>

      {imports.error ? (
        <ErrorState error={imports.error} onRetry={imports.reload} />
      ) : !imports.items || imports.loading ? (
        <ListSkeleton rows={3} />
      ) : imports.items.length === 0 ? (
        <EmptyState icon={FileSpreadsheet} title={status === 'ALL' ? 'No imports yet' : 'No imports with this status'} />
      ) : (
        <>
          <ul id="imports-list" className="flex flex-col gap-2">
            {pages.rows.map((job) => (
              <li key={job.id}>
                <Link
                  href={`/imports/review?id=${job.id}`}
                  className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 shadow-card transition-[border-color,transform] duration-100 ease-out hover:border-border-strong active:scale-[0.99]"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-muted">
                    <FileSpreadsheet aria-hidden className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-body font-semibold text-fg">{job.fileName}</span>
                      <StatusBadge status={job.status} />
                    </span>
                    <span className="block truncate text-meta text-muted">
                      {formatInteger(job.rowCount)} rows · {job.createCount} new · {job.updateCount} updates · {job.unchangedCount} unchanged ·{' '}
                      {job.invalidCount} with problems
                    </span>
                    <span className="block truncate text-meta text-subtle">
                      {job.uploadedBy.firstName} {job.uploadedBy.lastName} · {formatDateTime(job.createdAt)} · {formatBytes(job.sizeBytes)}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-subtle" />
                </Link>
              </li>
            ))}
          </ul>
          <Pagination {...pages.pagination} label="Imports" controls="imports-list" />
        </>
      )}
    </>
  );
}

const PERIODS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '', label: 'All time' },
];

const SEARCH_LIMIT = 100;

/** GET /search/failed: what shoppers searched for and found nothing. */
function FailedSearchesPanel() {
  const [sort, setSort] = useState('count');
  const [days, setDays] = useState('30');
  const searches = useResource(() => importsService.failedSearches({ sort, days: days ? Number(days) : undefined, limit: SEARCH_LIMIT }), [sort, days]);

  // Figures for the period, from the terms loaded (the API returns at most 100).
  const kpiData = useMemo(() => {
    const list = searches.data;
    if (!list) return undefined;
    const top = list.reduce((best, s) => (!best || s.searchCount > best.searchCount ? s : best), null);
    const latest = list.reduce((best, s) => (!best || s.lastSearchedAt > best.lastSearchedAt ? s : best), null);
    return {
      terms: list.length,
      capped: list.length >= SEARCH_LIMIT,
      times: list.reduce((sum, s) => sum + s.searchCount, 0),
      top,
      latest,
    };
  }, [searches.data]);
  const kpiCards = [
    {
      id: 'terms',
      label: 'Searches with no results',
      value: (d) => d.terms,
      caption: (d) => (d.capped ? `The top ${SEARCH_LIMIT} different searches` : 'Different searches'),
    },
    { id: 'times', label: 'Times searched', value: (d) => d.times, caption: () => 'Shoppers who found nothing', captionTone: 'warning' },
    {
      id: 'top',
      label: 'Most searched',
      value: (d) => (d.top ? `“${d.top.query}”` : 'None'),
      caption: (d) => (d.top ? `${formatInteger(d.top.searchCount)} times` : 'Nothing in this period'),
    },
    {
      id: 'latest',
      label: 'Latest',
      value: (d) => (d.latest ? `“${d.latest.query}”` : 'None'),
      caption: (d) => (d.latest ? formatDateTime(d.latest.lastSearchedAt) : 'Nothing in this period'),
    },
  ];

  return (
    <>
      {!searches.error && <KpiGrid label="Search summary" cards={kpiCards} data={kpiData} />}
      <p className="mb-3 text-caption text-muted">
        Use these to add keywords to products, or to spot products and categories that customers expect.
      </p>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <SelectField
          label="Order"
          hideLabel
          className="sm:w-48"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          options={[
            { value: 'count', label: 'Most searched' },
            { value: 'recent', label: 'Most recent' },
          ]}
        />
        <SelectField label="Period" hideLabel className="sm:w-44" value={days} onChange={(e) => setDays(e.target.value)} options={PERIODS} />
      </div>
      {searches.error ? (
        <ErrorState error={searches.error} onRetry={searches.reload} />
      ) : !searches.data ? (
        <ListSkeleton rows={4} />
      ) : searches.data.length === 0 ? (
        <EmptyState icon={SearchX} title="Every search found something" description="Nothing in this period." />
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-border bg-surface shadow-card">
          <table className="w-full min-w-[32rem] text-left text-body">
            <thead className="border-b border-border text-meta text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Search
                </th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">
                  Times
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  First
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Last
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {searches.data.map((s) => (
                <tr key={s.query}>
                  <td className="px-4 py-3 font-semibold text-fg">“{s.query}”</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatInteger(s.searchCount)}</td>
                  <td className="px-4 py-3 text-muted">{formatDateTime(s.firstSearchedAt)}</td>
                  <td className="px-4 py-3 text-muted">{formatDateTime(s.lastSearchedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
