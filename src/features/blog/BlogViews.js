'use client';

import { Archive, CalendarClock, Check, FolderTree, Mail, Pencil, Plus, RotateCcw, Send, Star, StarOff, Trash2, Undo2 } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { mono } from '@/components/screens/cells';
import { ListScreen } from '@/components/screens/ListScreen';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SeriesChart } from '@/components/ui/Charts';
import { Stacked } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, Panel } from '@/components/ui/Panel';
import { EmptyState, ListSkeleton, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { formatDate, formatDateTime, isoToLondon, londonToIso } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { articlePath, BLOG_STATUSES, BLOG_TYPES, blogService, FEATURED_SLOTS } from '@/lib/services/blog';

export const TYPE_LABELS = { BLOG: 'Blog article', NEWS: 'Industry news', GUIDE: 'Technical guide', ANNOUNCEMENT: 'Announcement' };
export const STAGE_LABELS = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Pending approval',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
  SCHEDULED: 'Scheduled',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

/** Status badge plus the draft revision's stage when a live article is being revised. */
export function ArticleStatus({ article: a }) {
  return (
    <span className="flex flex-wrap gap-1">
      <StatusBadge status={a.status} label={STAGE_LABELS[a.status]} />
      {a.revisionStatus && <StatusBadge status={a.revisionStatus} label={`v${a.version} ${STAGE_LABELS[a.revisionStatus].toLowerCase()}`} />}
    </span>
  );
}

/** Blogs and News are separate sections built from the same screens. News has no categories. */
export const SECTIONS = {
  blog: { kind: 'blog', base: '/blog', label: 'Blogs', title: 'All blogs', back: 'Back to blogs', add: 'Add blog', description: 'Editorial articles, technical guides and product announcements for the BBEW storefront.' },
  news: { kind: 'news', base: '/news', label: 'News', title: 'All news', back: 'Back to news', add: 'Add news', description: 'Industry and company news. Publishing emails it to everyone subscribed to news.' },
};

const listCards = ({ kind, base }) => [
  { id: 'total', label: kind === 'news' ? 'Total news' : 'Total blogs', value: (d) => d.total, caption: (d) => (kind === 'news' ? 'All stages' : `${d.categories} categories · ${d.activeCategories} active`) },
  { id: 'published', label: 'Published', value: (d) => d.published, caption: () => 'Live on the storefront', href: `${base}?tab=PUBLISHED` },
  { id: 'draft', label: 'Drafts', value: (d) => d.draft, caption: () => 'Work in progress', href: `${base}?tab=DRAFT` },
  { id: 'pending', label: 'Pending approval', value: (d) => d.pending, caption: () => 'Awaiting editorial sign-off', captionTone: 'warning', href: `${base}/publication?tab=PENDING_APPROVAL` },
  { id: 'scheduled', label: 'Scheduled', value: (d) => d.scheduled, caption: () => 'Queued in Europe/London', href: `${base}?tab=SCHEDULED` },
  { id: 'archived', label: 'Archived', value: (d) => d.archived, caption: () => 'Hidden from the storefront', href: `${base}?tab=ARCHIVED` },
  { id: 'featured', label: 'Homepage featured', value: (d) => `${d.featured} of ${FEATURED_SLOTS}`, caption: () => 'Synced with the CMS homepage', href: `${base}/publication` },
  { id: 'failures', label: 'Publication failures', value: (d) => d.failures, caption: (d) => (d.failures ? 'Retry from publication management' : 'None'), captionTone: 'danger', href: `${base}/publication` },
];

function BlogInsights({ kind }) {
  const data = useResource(() => blogService.summary(kind), [kind]);
  return (
    <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Panel title="Publishing cadence" description="Articles published per month, Europe/London" className="lg:col-span-2">
        {data.data ? <SeriesChart points={data.data.cadence} caption="Articles published per month" /> : <Skeleton className="h-44" />}
      </Panel>
      <Panel title="Storefront engagement">
        <DefinitionList
          columns={1}
          items={[
            { label: '30-day article views', value: 'Not available' },
            { label: 'Average read completion', value: 'Not available' },
            { label: 'Related product click-throughs', value: 'Not available' },
          ]}
        />
        <p className="mt-3 text-caption text-muted">Readership figures need storefront analytics, which the backend does not record yet.</p>
      </Panel>
    </div>
  );
}

/** All blogs or all news, design 115. @param {{ kind?: 'blog' | 'news' }} props */
export function BlogListView({ kind = 'blog' }) {
  const section = SECTIONS[kind];
  const news = kind === 'news';
  const { toast } = useToast();
  const [reloadKey, setReloadKey] = useState(0);
  const options = useResource(() => Promise.all([blogService.allCategories(), blogService.authors(kind)]), [kind]);
  const [cats, authors] = options.data ?? [[], []];
  const bulk = async (rows, fn, eligible, message, clear) => {
    const results = await Promise.allSettled(eligible.map((a) => fn(a.id)));
    const failed = results.filter((r) => r.status === 'rejected').length;
    toast({ title: message(eligible.length - failed), description: rows.length > eligible.length ? `${rows.length - eligible.length} selected articles were not eligible.` : undefined, tone: failed ? 'warning' : 'success' });
    clear();
    setReloadKey((k) => k + 1);
  };
  return (
    <ListScreen
      id={kind}
      eyebrow="Content"
      title={section.title}
      description={section.description}
      actions={
        <>
          <Button variant="secondary" icon={CalendarClock} href={`${section.base}/publication`}>
            Publication
          </Button>
          {news ? (
            <Button variant="secondary" icon={Mail} href="/news/subscribers">
              Subscribers
            </Button>
          ) : (
            <Button variant="secondary" icon={FolderTree} href="/blog/categories">
              Categories
            </Button>
          )}
          <Button icon={Plus} href={`${section.base}/new`}>
            {section.add}
          </Button>
        </>
      }
      kpis={{ label: 'Article summary', cards: listCards(section), load: () => blogService.summary(kind), initialCount: 4 }}
      insights={<BlogInsights kind={kind} />}
      tabs={BLOG_STATUSES.map((s) => ({ value: s, label: STAGE_LABELS[s] }))}
      tabLabel="Article status"
      load={(q) => blogService.list({ ...q, filters: { ...q.filters, kind } })}
      counts={(q) => blogService.counts({ ...q, filters: { ...q.filters, kind } })}
      searchPlaceholder="Search title, slug, tag, author or linked SKU…"
      filters={[
        ...(news ? [] : [
        { key: 'type', label: 'Type', options: [{ value: 'ALL', label: 'All types' }, ...BLOG_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] }))] },
        { key: 'categoryId', label: 'Category', options: [{ value: 'ALL', label: 'All categories' }, ...cats.map((c) => ({ value: c.id, label: c.parent ? `${c.parent.name} › ${c.name}` : c.name }))] },
        ]),
        { key: 'author', label: 'Author', options: [{ value: 'ALL', label: 'All authors' }, ...authors.map((a) => ({ value: a, label: a }))] },
      ]}
      columns={[
        { key: 'title', header: 'Article', primary: true, cell: (a) => <Stacked main={a.title} detail={articlePath(a)} /> },
        ...(news ? [] : [{ key: 'type', header: 'Type', mobile: 'subtitle', cell: (a) => TYPE_LABELS[a.type] }]),
        {
          key: 'category',
          header: news ? 'Tags' : 'Category and tags',
          cell: (a) => (
            <div className="flex flex-col gap-1">
              {a.category && <span className="text-body">{a.category.name}</span>}
              <span className="flex flex-wrap gap-1">
                {a.tags.slice(0, 3).map((t) => (
                  <Badge key={t.id}>{t.name}</Badge>
                ))}
              </span>
            </div>
          ),
        },
        { key: 'author', header: 'Author', mobile: news ? 'subtitle' : undefined, cell: (a) => a.author },
        ...(news ? [{ key: 'emailed', header: 'Emailed to', cell: (a) => (a.emailedTo == null ? '—' : `${a.emailedTo} subscribers`) }] : []),
        { key: 'status', header: 'Status', mobile: 'end', cell: (a) => <ArticleStatus article={a} /> },
        { key: 'updated', header: 'Updated or scheduled', cell: (a) => <Stacked main={a.scheduledAt ? formatDateTime(a.scheduledAt) : formatDate(a.updatedAt)} detail={a.scheduledAt ? 'Scheduled' : 'Updated'} /> },
      ]}
      rowHref={(a) => `${section.base}/edit?id=${a.id}`}
      caption={section.label}
      reloadKey={reloadKey}
      bulkActions={(rows, clear) => {
        const publishable = rows.filter((a) => ['APPROVED', 'SCHEDULED'].includes(a.revisionStatus ?? a.status));
        const draftable = rows.filter((a) => !['PUBLISHED', 'DRAFT'].includes(a.status));
        const archivable = rows.filter((a) => a.status !== 'ARCHIVED');
        return (
          <>
            <Button size="sm" icon={Send} disabled={!publishable.length} onClick={() => bulk(rows, blogService.publish, publishable, (n) => `${n} articles published`, clear)}>
              Publish {publishable.length} eligible
            </Button>
            <Button size="sm" variant="secondary" icon={Undo2} disabled={!draftable.length} onClick={() => bulk(rows, blogService.moveToDraft, draftable, (n) => `${n} articles moved to draft`, clear)}>
              Move to draft
            </Button>
            <Button size="sm" variant="secondary" icon={Archive} disabled={!archivable.length} onClick={() => bulk(rows, blogService.archive, archivable, (n) => `${n} articles archived`, clear)}>
              Archive
            </Button>
          </>
        );
      }}
    />
  );
}

// ------------------------------------------------------------------- categories (118)

const CATEGORY_CARDS = [
  { id: 'total', label: 'Blog categories', value: (d) => d.total, caption: (d) => `${d.active} active · ${d.archived} archived` },
  { id: 'top', label: 'Top-level categories', value: (d) => d.topLevel, caption: (d) => `${d.nested} nested sub-categories` },
  { id: 'categorised', label: 'Categorised articles', value: (d) => d.categorised, caption: (d) => `${d.uncategorised} uncategorised` },
  { id: 'tags', label: 'Article tags', value: (d) => d.tags, caption: () => 'Shared across articles' },
  { id: 'empty', label: 'Empty categories', value: (d) => d.empty, caption: () => 'Safe to delete' },
  { id: 'dupes', label: 'Duplicate tag candidates', value: (d) => d.duplicates, caption: () => 'Ready to merge' },
];

const CATEGORY_VIEWS = [
  { value: 'list', label: 'All categories' },
  { value: 'tree', label: 'Hierarchy' },
  { value: 'tags', label: 'Article tags' },
  { value: 'merge', label: 'Merge duplicate tags' },
];

/** Blog categories and tags, design 118. Separate from product categories. */
export function BlogCategoriesView() {
  const [view, setView] = useState('list');
  const [editing, setEditing] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const summary = useResource(() => blogService.categorySummary(), [reloadKey]);
  const reload = () => setReloadKey((k) => k + 1);
  useLayoutEffect(() => () => setEditing(null), []);

  const switcher = <Tabs tabs={CATEGORY_VIEWS} value={view} onChange={setView} ariaLabel="Categories and tags view" variant="underline" className="mb-4" />;

  return (
    <>
      {view === 'list' ? (
        <ListScreen
          back={{ href: '/blog', label: 'Back to blogs' }}
          id="blog-categories"
          eyebrow="Blogs"
          title="Blog categories and tags"
          description="Editorial categories (one level of nesting) and article tags. These are separate from the product catalogue."
          actions={
            <>
              <Button variant="secondary" href="/categories">
                Product categories
              </Button>
              <Button icon={Plus} onClick={() => setEditing({ name: '', parentId: '' })}>
                Add category
              </Button>
            </>
          }
          kpis={{ label: 'Taxonomy summary', cards: CATEGORY_CARDS, load: blogService.categorySummary, columns: 6 }}
          insights={switcher}
          tabs={[
            { value: 'TOP', label: 'Top level' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'ARCHIVED', label: 'Archived' },
            { value: 'EMPTY', label: 'Empty' },
          ]}
          tabLabel="Category filter"
          load={blogService.listCategories}
          counts={blogService.categoryCounts}
          searchPlaceholder="Search category name or slug…"
          columns={[
            { key: 'name', header: 'Category', primary: true, cell: (c) => <Stacked main={c.name} detail={`/blog/category/${c.slug}`} /> },
            { key: 'parent', header: 'Parent', mobile: 'subtitle', cell: (c) => c.parent?.name ?? 'Top level' },
            { key: 'articles', header: 'Articles', align: 'right', cell: (c) => c.articles },
            { key: 'status', header: 'Visibility', mobile: 'end', cell: (c) => <StatusBadge status={c.status} /> },
          ]}
          onRowOpen={(c) => setEditing({ ...c, parentId: c.parentId ?? '' })}
          caption="Blog categories"
          reloadKey={reloadKey}
        />
      ) : (
        <>
          <PageHeader back={{ href: '/blog', label: 'Back to blogs' }} eyebrow="Blogs" title="Blog categories and tags" description="Editorial categories (one level of nesting) and article tags. These are separate from the product catalogue." />
          <KpiGrid label="Taxonomy summary" cards={CATEGORY_CARDS} data={summary.data} error={summary.error} onRetry={summary.reload} columns={6} className="mb-5" />
          {switcher}
          {view === 'tree' && <CategoryTree reloadKey={reloadKey} />}
          {view === 'tags' && <TagList reloadKey={reloadKey} />}
          {view === 'merge' && <MergeTags reloadKey={reloadKey} onMerged={reload} />}
        </>
      )}
      {editing && <CategoryDialog key={editing.id ?? 'new'} category={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  );
}

function CategoryTree({ reloadKey }) {
  const tree = useResource(() => blogService.categoryTree(), [reloadKey]);
  if (!tree.data) return <ListSkeleton rows={6} />;
  return (
    <Panel title="Category hierarchy">
      <ul className="flex flex-col gap-3">
        {tree.data.map((c) => (
          <li key={c.id}>
            <p className="flex flex-wrap items-center gap-2 text-body text-fg">
              {c.name} <span className="text-muted">({c.articles} articles)</span>
              {c.status === 'ARCHIVED' && <StatusBadge status="ARCHIVED" />}
            </p>
            {c.children.length > 0 && (
              <ul className="mt-1 ml-4 flex flex-col gap-1 border-l border-border pl-3">
                {c.children.map((x) => (
                  <li key={x.id} className="text-caption text-muted">
                    {x.name} ({x.articles} articles){x.status === 'ARCHIVED' && ' · archived'}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function TagList({ reloadKey }) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [extra, setExtra] = useState(0);
  const [error, setError] = useState(null);
  const list = useResource(() => blogService.listTags(), [reloadKey, extra]);
  const add = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const t = await blogService.addTag(name);
      toast({ title: `Tag “${t.name}” added`, tone: 'success' });
      setName('');
      setExtra((k) => k + 1);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Panel title="Article tags" description={list.data ? `${list.data.length} tags` : undefined}>
      <form onSubmit={add} className="mb-4 flex flex-wrap items-end gap-2">
        <TextField label="New tag" value={name} onChange={(e) => setName(e.target.value)} error={error ?? undefined} className="min-w-48 flex-1" />
        <Button type="submit" variant="secondary" icon={Plus}>
          Add tag
        </Button>
      </form>
      {list.data ? (
        <ul className="flex flex-wrap gap-2">
          {list.data.map((t) => (
            <li key={t.id}>
              <Badge>
                {t.name} · {t.articles}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <Skeleton className="h-24" />
      )}
    </Panel>
  );
}

function MergeTags({ reloadKey, onMerged }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(null);
  const list = useResource(() => blogService.mergeCandidates(), [reloadKey]);
  if (!list.data) return <ListSkeleton rows={3} />;
  if (!list.data.length) return <EmptyState title="No duplicate tags" description="Tags that differ only by spaces, case or punctuation appear here." />;
  return (
    <Panel title="Merge duplicate tags" description="Articles move to the kept tag, so article links keep working.">
      <ul className="flex flex-col divide-y divide-border">
        {list.data.map(({ from, into }) => (
          <li key={from.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="text-body text-fg">
              Merge <strong className="font-semibold">{from.name}</strong> ({from.articles} articles) into <strong className="font-semibold">{into.name}</strong> ({into.articles} articles)
            </p>
            <Button
              size="sm"
              loading={busy === from.id}
              onClick={async () => {
                setBusy(from.id);
                await blogService.mergeTags(from.id, into.id);
                toast({ title: `${from.name} merged into ${into.name}`, tone: 'success' });
                setBusy(null);
                onMerged();
              }}
            >
              Merge tags
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function CategoryDialog({ category, onClose, onSaved }) {
  const { toast } = useToast();
  const [form, setForm] = useState(category);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const parents = useResource(() => blogService.listCategories({ tab: 'TOP' }), []);
  const run = async (key, fn, message) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      toast({ title: message, tone: 'success' });
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  };
  const existing = Boolean(category.id);
  return (
    <Dialog
      open
      onClose={onClose}
      title={existing ? 'Edit blog category' : 'Add blog category'}
      footer={
        <>
          {existing && category.articles === 0 && (
            <Button variant="ghost" icon={Trash2} loading={busy === 'delete'} onClick={() => run('delete', () => blogService.deleteCategory(category.id), 'Category deleted')}>
              Delete
            </Button>
          )}
          {existing && category.articles > 0 && (
            <Button
              variant="ghost"
              icon={category.status === 'ARCHIVED' ? RotateCcw : Archive}
              loading={busy === 'status'}
              onClick={() => run('status', () => blogService.setCategoryStatus(category.id, category.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED'), category.status === 'ARCHIVED' ? 'Category restored' : 'Category archived')}
            >
              {category.status === 'ARCHIVED' ? 'Restore' : 'Archive'}
            </Button>
          )}
          <Button loading={busy === 'save'} onClick={() => run('save', () => blogService.saveCategory(form), 'Category saved')}>
            Save category
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField label="Category name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <SelectField
          label="Parent category"
          value={form.parentId}
          onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}
          options={[{ value: '', label: 'None (top level)' }, ...(parents.data ?? []).filter((p) => p.id !== category.id).map((p) => ({ value: p.id, label: p.name }))]}
        />
        {existing && category.articles > 0 && (
          <p className="text-caption text-muted">
            {category.articles} articles use this category. Archiving hides the category page; articles stay published. Renaming keeps a redirect from the old URL.
          </p>
        )}
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------- publication (119)

const publicationCards = ({ base }) => [
  { id: 'draft', label: 'Drafts in progress', value: (d) => d.draft, href: `${base}/publication?tab=DRAFT` },
  { id: 'pending', label: 'Pending approval', value: (d) => d.pending, href: `${base}/publication?tab=PENDING_APPROVAL` },
  { id: 'changes', label: 'Changes requested', value: (d) => d.changesRequested, href: `${base}/publication?tab=CHANGES_REQUESTED` },
  { id: 'approved', label: 'Approved, ready', value: (d) => d.approved, href: `${base}/publication?tab=APPROVED` },
  { id: 'scheduled', label: 'Scheduled', value: (d) => d.scheduled, caption: () => 'Europe/London', href: `${base}/publication?tab=SCHEDULED` },
  { id: 'published', label: 'Published', value: (d) => d.published, href: `${base}/publication?tab=PUBLISHED` },
  { id: 'featured', label: 'Homepage featured', value: (d) => `${d.featured} of ${FEATURED_SLOTS}` },
  { id: 'failures', label: 'Publication failures', value: (d) => d.failures, captionTone: 'danger', caption: (d) => (d.failures ? 'Retry below' : 'None') },
];

function nextAction(a) {
  const stage = a.revisionStatus ?? a.status;
  return { PENDING_APPROVAL: 'Review', APPROVED: 'Schedule', SCHEDULED: 'Reschedule', CHANGES_REQUESTED: 'Inspect notes', DRAFT: 'Open draft' }[stage] ?? 'Open';
}

/** Publication management, design 119: approval, scheduling, featured slots and retries. */
export function PublicationView({ kind = 'blog' }) {
  const section = SECTIONS[kind];
  const [open, setOpen] = useState(null);
  const [scheduling, setScheduling] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);
  useLayoutEffect(
    () => () => {
      setOpen(null);
      setScheduling(false);
    },
    [],
  );
  return (
    <>
      <ListScreen
        back={{ href: section.base, label: section.back }}
        id="publication"
        eyebrow={section.label}
        title="Publication management"
        description="Editorial approval, Europe/London scheduling, homepage featured slots and publication retries. Authors cannot approve their own articles."
        actions={
          <Button icon={CalendarClock} onClick={() => setScheduling(true)}>
            Schedule article
          </Button>
        }
        kpis={{ label: 'Workflow summary', cards: publicationCards(section), load: () => blogService.summary(kind) }}
        insights={<PublicationPanels kind={kind} reloadKey={reloadKey} onChanged={reload} onOpen={setOpen} />}
        tabs={BLOG_STATUSES.map((s) => ({ value: s, label: STAGE_LABELS[s] }))}
        tabLabel="Workflow stage"
        load={(q) => blogService.list({ ...q, filters: { ...q.filters, kind } })}
        counts={(q) => blogService.counts({ ...q, filters: { ...q.filters, kind } })}
        searchPlaceholder="Search article title or author…"
        columns={[
          { key: 'title', header: 'Article', primary: true, cell: (a) => a.title },
          { key: 'author', header: 'Author', mobile: 'subtitle', cell: (a) => a.author },
          { key: 'stage', header: 'Workflow stage', mobile: 'end', cell: (a) => <ArticleStatus article={a} /> },
          { key: 'schedule', header: 'Target schedule', cell: (a) => (a.scheduledAt ? formatDateTime(a.scheduledAt) : '—') },
          { key: 'next', header: 'Next step', cell: (a) => <span className="text-caption text-muted">{nextAction(a)}</span> },
        ]}
        onRowOpen={setOpen}
        caption="Editorial workflow"
        reloadKey={reloadKey}
      />
      {open && (
        <ReviewDrawer
          key={open.id}
          article={open}
          onClose={() => setOpen(null)}
          onChanged={async () => {
            reload();
            setOpen(await blogService.get(open.id));
          }}
        />
      )}
      <ScheduleDialog kind={kind} open={scheduling} onClose={() => setScheduling(false)} onDone={reload} />
    </>
  );
}

function PublicationPanels({ kind, reloadKey, onChanged, onOpen }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(null);
  const data = useResource(() => Promise.all([blogService.calendar(kind), blogService.featured(), blogService.failures(kind)]), [kind, reloadKey]);
  const [calendar, featured, failures] = data.data ?? [];
  const act = async (key, fn, message) => {
    setBusy(key);
    try {
      await fn();
      toast({ title: message, tone: 'success' });
      onChanged();
    } catch (e) {
      toast({ title: errorMessage(e), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  };
  if (!data.data) return <Skeleton className="mb-5 h-48" />;
  return (
    <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Panel title="Publication calendar" description="Next scheduled, Europe/London">
        {calendar.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {calendar.slice(0, 5).map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onOpen(a)} className="flex min-h-11 w-full flex-col items-start py-2 text-left hover:text-link">
                  <span className="text-meta text-muted">{formatDateTime(a.scheduledAt)}</span>
                  <span className="text-body">{a.title}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-caption text-muted">Nothing scheduled.</p>
        )}
      </Panel>
      <Panel title="Homepage featured articles" description={`${featured.length} of ${FEATURED_SLOTS} slots · shown in the CMS homepage blog section`}>
        <ol className="flex flex-col gap-2">
          {featured.map((a, i) => (
            <li key={a.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0 text-body">
                {i + 1}. {a.title}
              </span>
              <Button variant="ghost" size="sm" icon={StarOff} loading={busy === a.id} aria-label={`Remove ${a.title} from the homepage`} onClick={() => act(a.id, () => blogService.setFeatured(a.id, false), 'Removed from the homepage')} />
            </li>
          ))}
        </ol>
        <Button variant="ghost" size="sm" href="/cms/homepage" className="mt-2">
          Manage homepage sections
        </Button>
      </Panel>
      <Panel title="Publication failures">
        {failures.length ? (
          <ul className="flex flex-col gap-3">
            {failures.map((f) => (
              <li key={f.id} className="rounded-md border border-danger/40 bg-danger-soft p-3 text-fg">
                <p className="text-body font-semibold">{f.reason}</p>
                <p className="text-meta text-muted">
                  {f.article.title} · {formatDateTime(f.at)}
                </p>
                <Button size="sm" variant="secondary" icon={RotateCcw} className="mt-2" loading={busy === f.id} onClick={() => act(f.id, () => blogService.retryPublication(f.articleId), 'Article published')}>
                  Retry publication
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-caption text-muted">No failed publications.</p>
        )}
      </Panel>
    </div>
  );
}

function ReviewDrawer({ article: a, onClose, onChanged }) {
  const { toast } = useToast();
  const [note, setNote] = useState('');
  const [when, setWhen] = useState(() => isoToLondon(a.scheduledAt));
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const stage = a.revisionStatus ?? a.status;
  const run = async (key, fn, message) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      toast({ title: message, tone: 'success' });
      await onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Dialog open onClose={onClose} size="drawer" title="Editorial review" description={a.title}>
      <div className="flex flex-col gap-4">
        <ArticleStatus article={a} />
        <DefinitionList
          columns={1}
          items={[
            { label: 'Author', value: a.author },
            { label: a.category ? 'Type and category' : 'Type', value: [TYPE_LABELS[a.type], a.category?.name].filter(Boolean).join(' · ') },
            { label: 'URL', value: mono(articlePath(a)) },
            { label: 'Version', value: a.liveVersion ? `v${a.version} (v${a.liveVersion} live)` : `v${a.version}` },
          ]}
        />
        {a.reviewNote && (
          <div className="rounded-md border border-border bg-surface-2 p-3">
            <p className="text-meta text-muted">Reviewer notes</p>
            <p className="text-body text-fg">{a.reviewNote}</p>
          </div>
        )}
        {stage === 'PENDING_APPROVAL' && (
          <>
            {a.selfAuthored && <p className="rounded-md border border-warning/40 bg-warning-soft p-3 text-body text-fg">You wrote this article, so another editor must approve it.</p>}
            <TextArea label="Reviewer notes" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Editorial feedback or approval confirmation" />
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" loading={busy === 'changes'} onClick={() => run('changes', () => blogService.requestChanges(a.id, note), 'Changes requested')}>
                Request changes
              </Button>
              <Button icon={Check} disabled={a.selfAuthored} loading={busy === 'approve'} onClick={() => run('approve', () => blogService.approve(a.id, note), 'Approved for publication')}>
                Approve for publication
              </Button>
            </div>
          </>
        )}
        {['APPROVED', 'SCHEDULED'].includes(stage) && (
          <fieldset className="grid grid-cols-1 gap-3 rounded-md border border-border p-4 sm:grid-cols-2">
            <legend className="px-1 text-body font-semibold text-fg">{stage === 'SCHEDULED' ? 'Reschedule' : 'Schedule'} (Europe/London)</legend>
            <TextField label="Publish date" type="date" value={when.date} onChange={(e) => setWhen((w) => ({ ...w, date: e.target.value }))} />
            <TextField label="Time" type="time" value={when.time} onChange={(e) => setWhen((w) => ({ ...w, time: e.target.value }))} />
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button variant="secondary" icon={CalendarClock} loading={busy === 'schedule'} onClick={() => run('schedule', () => blogService.schedule(a.id, londonToIso(when.date, when.time)), 'Publication scheduled')}>
                Confirm schedule
              </Button>
              <Button icon={Send} loading={busy === 'publish'} onClick={() => run('publish', () => blogService.publish(a.id), 'Article published')}>
                Publish now
              </Button>
            </div>
          </fieldset>
        )}
        {a.status === 'PUBLISHED' && !a.revisionStatus && (
          <Button variant="secondary" icon={a.featured ? StarOff : Star} loading={busy === 'feature'} onClick={() => run('feature', () => blogService.setFeatured(a.id, !a.featured), a.featured ? 'Removed from the homepage' : 'Featured on the homepage')}>
            {a.featured ? 'Remove from homepage' : 'Feature on homepage'}
          </Button>
        )}
        <Button variant="ghost" icon={Pencil} href={`${a.type === 'NEWS' ? '/news' : '/blog'}/edit?id=${a.id}`}>
          Open in editor
        </Button>
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function ScheduleDialog({ kind, open, onClose, onDone }) {
  const approved = useResource(() => (open ? blogService.list({ tab: 'APPROVED', filters: { kind } }) : Promise.resolve([])), [kind, open]);
  const [id, setId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('08:00');
  const options = approved.data ?? [];
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Schedule publication"
      description="Only approved articles can be scheduled. Times are Europe/London."
      confirmLabel="Confirm schedule"
      successMessage="Publication scheduled"
      onConfirm={async () => {
        if (!id) throw new Error('Choose an approved article.');
        await blogService.schedule(id, londonToIso(date, time));
        setId('');
        onDone();
      }}
    >
      <SelectField label="Article" value={id} onChange={(e) => setId(e.target.value)} options={[{ value: '', label: options.length ? 'Choose an approved article' : 'No approved articles' }, ...options.map((a) => ({ value: a.id, label: a.title }))]} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label="Publish date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
    </ActionDialog>
  );
}
