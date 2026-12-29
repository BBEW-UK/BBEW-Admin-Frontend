'use client';

import { Copy, History, Plus, Save, Send, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { RecordColumns, RecordLoader } from '@/components/screens/RecordScreen';
import { ProductCell } from '@/components/screens/ProductCell';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { DefinitionList, Panel, Timeline } from '@/components/ui/Panel';
import { errorMessage } from '@/lib/api/errors';
import { formatDateTime } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useResource } from '@/lib/hooks/useResource';
import { articlePath, BLOG_TYPES, blogService } from '@/lib/services/blog';

import { ArticleStatus, SECTIONS, TYPE_LABELS } from './BlogViews';

/** Content blocks the editor can insert (design 116). Rendered by the storefront. */
const BLOCKS = ['BS 7671 callout', 'Technical spec table', 'Related product strip', 'Trade account call to action', 'Two-column image gallery', 'Datasheet card', 'Key takeaways box', 'Contractor quote'];

const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

/** Add (design 116) and edit (design 117) a blog or a news article. @param {{ kind?: 'blog' | 'news' }} props */
export function ArticleEditor({ kind = 'blog' }) {
  const section = SECTIONS[kind];
  const params = useSearchParams();
  const id = params.get('id');
  if (!id) return <Editor article={null} section={section} />;
  return (
    <RecordLoader key={params.get('v') ?? ''} get={blogService.get} backHref={section.base} backLabel={section.back} noun="Article">
      {(a) => <Editor key={`${a.id}-${a.version}-${a.status}-${a.revisionStatus}`} article={a} section={section} />}
    </RecordLoader>
  );
}

function Editor({ article, section }) {
  const news = section.kind === 'news';
  const router = useRouter();
  const { toast } = useToast();
  const [form, setForm] = useState(() => ({
    title: article?.title ?? '',
    slug: article?.slug ?? '',
    type: article?.type ?? (news ? 'NEWS' : 'BLOG'),
    categoryId: article?.categoryId ?? '',
    tagIds: article?.tagIds ?? [],
    excerpt: article?.excerpt ?? '',
    body: article?.body ?? '',
    imageAlt: article?.imageAlt ?? '',
    products: article?.products ?? [],
    seoTitle: article?.seoTitle ?? '',
    seoDescription: article?.seoDescription ?? '',
  }));
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  useLayoutEffect(() => () => setHistoryOpen(false), []);
  const options = useResource(() => Promise.all([blogService.allCategories(), blogService.allTags()]), []);
  const [cats, tags] = options.data ?? [[], []];
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const slug = form.slug || slugify(form.title);
  const live = article?.liveVersion != null && article.status === 'PUBLISHED';
  const slugChanged = live && slug !== article.slug;
  const excerptLength = form.excerpt.length;

  const save = async (submit) => {
    setBusy(submit ? 'submit' : 'draft');
    setError(null);
    try {
      if (!news && !form.categoryId) throw new Error('Choose a category.');
      const saved = await blogService.save({ ...form, id: article?.id, slug, productIds: form.products.map((p) => p.id) }, { submit });
      toast({ title: submit ? `v${saved.version} submitted for approval` : 'Draft saved', description: saved.revisionStatus ? `Visitors still see v${saved.liveVersion} until v${saved.version} is published.` : undefined, tone: 'success' });
      router.push(submit ? `${section.base}/publication?tab=PENDING_APPROVAL` : `${section.base}/edit?id=${saved.id}`);
      if (!submit) setBusy(null);
    } catch (e) {
      setError(e instanceof Error && !e.code ? e.message : errorMessage(e));
      setBusy(null);
    }
  };

  const duplicate = async () => {
    setBusy('duplicate');
    try {
      const copy = await blogService.duplicate(article.id);
      toast({ title: 'Duplicated as a new draft', tone: 'success' });
      router.push(`${section.base}/edit?id=${copy.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={section.label}
        title={article ? article.title : section.add}
        description={article ? undefined : 'Link products by SKU; never type trade prices into articles. The storefront shows each customer their own price.'}
        actions={
          <>
            {article && (
              <>
                <Button variant="ghost" icon={History} onClick={() => setHistoryOpen(true)}>
                  Versions (v{article.version})
                </Button>
                <Button variant="ghost" icon={Copy} loading={busy === 'duplicate'} onClick={duplicate}>
                  Duplicate
                </Button>
              </>
            )}
            <Button variant="secondary" icon={Save} loading={busy === 'draft'} onClick={() => save(false)}>
              {live ? 'Save revision' : 'Save draft'}
            </Button>
            <Button icon={Send} loading={busy === 'submit'} onClick={() => save(true)}>
              Submit for approval
            </Button>
          </>
        }
      />
      {live && (
        <p className="mb-4 rounded-md border border-info/40 bg-info-soft p-3 text-body text-fg">
          v{article.liveVersion} is live (published {formatDateTime(article.publishedAt)}). Visitors keep seeing it until {article.version > article.liveVersion ? `v${article.version}` : 'a new revision'} is approved and published.
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger-soft p-3 text-body text-fg">
          {error}
        </p>
      )}
      <RecordColumns
        main={
          <>
            <Panel title="Article details and URL">
              <div className="grid gap-4">
                <TextField label="Headline" value={form.title} onChange={(e) => set({ title: e.target.value })} />
                <TextField
                  label="URL slug"
                  value={form.slug}
                  onChange={(e) => set({ slug: slugify(e.target.value) })}
                  placeholder={slugify(form.title)}
                  hint={slugChanged ? `Changing a published URL adds a 301 redirect from ${articlePath(article)}.` : `bbew.co.uk${section.base}/${slug || '…'}`}
                />
                {!news && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <SelectField label="Content type" value={form.type} onChange={(e) => set({ type: e.target.value })} options={BLOG_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] }))} />
                  <SelectField
                    label="Category"
                    value={form.categoryId}
                    onChange={(e) => set({ categoryId: e.target.value })}
                    options={[{ value: '', label: 'Choose a category' }, ...cats.map((c) => ({ value: c.id, label: c.parent ? `${c.parent.name} › ${c.name}` : c.name }))]}
                  />
                </div>
                )}
                <TextArea
                  label="Excerpt"
                  rows={2}
                  value={form.excerpt}
                  onChange={(e) => set({ excerpt: e.target.value })}
                  hint={`${excerptLength} characters · aim for 140 to 180`}
                  error={excerptLength > 220 ? 'Keep the excerpt under 220 characters.' : undefined}
                />
              </div>
            </Panel>
            <Panel title="Featured image" description="16:9, 1600 × 900 recommended, WebP or JPG up to 2 MB">
              <div className="mb-4 grid aspect-video place-items-center rounded-md border border-dashed border-border-strong bg-surface-2 text-caption text-muted">
                {article?.hasImage ? 'Cover image selected' : 'No cover image'} · upload arrives with the media API
              </div>
              <TextField label="Image alt text" value={form.imageAlt} onChange={(e) => set({ imageAlt: e.target.value })} hint="Describes the image for screen readers" />
            </Panel>
            <Panel title="Article body">
              <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Insert content block">
                {BLOCKS.map((b) => (
                  <Button key={b} size="sm" variant="secondary" icon={Plus} onClick={() => set({ body: `${form.body.trimEnd()}\n\n[${b}]\n` })}>
                    {b}
                  </Button>
                ))}
              </div>
              <TextArea label="Body text" rows={14} value={form.body} onChange={(e) => set({ body: e.target.value })} />
              <p className="mt-2 text-meta text-muted">The rich text editor arrives with the blog API. Blocks in [brackets] are placeholders the storefront renders.</p>
            </Panel>
            <RelatedProducts value={form.products} onChange={(products) => set({ products })} />
            <Panel title="Search and social sharing" description="Social image 1200 × 630">
              <div className="grid gap-4">
                <TextField label="Meta title" value={form.seoTitle} onChange={(e) => set({ seoTitle: e.target.value })} hint={`${form.seoTitle.length} of 60 characters`} />
                <TextArea label="Meta description" rows={2} value={form.seoDescription} onChange={(e) => set({ seoDescription: e.target.value })} hint={`${form.seoDescription.length} of 160 characters`} />
              </div>
            </Panel>
          </>
        }
        side={
          <>
            <Panel title="Publishing">
              {article ? (
                <DefinitionList
                  columns={1}
                  items={[
                    { label: 'Status', value: <ArticleStatus article={article} /> },
                    { label: 'Author', value: article.author },
                    { label: 'Version', value: article.liveVersion ? `v${article.version} · v${article.liveVersion} live` : `v${article.version}` },
                    { label: 'Last updated', value: formatDateTime(article.updatedAt) },
                    ...(article.reviewNote ? [{ label: 'Reviewer notes', value: article.reviewNote }] : []),
                  ]}
                />
              ) : (
                <p className="text-caption text-muted">Unsaved draft. Another editor approves it before it can be scheduled or published.{news && ' Publishing emails it to everyone subscribed to news.'}</p>
              )}
            </Panel>
            <Panel title="Tags">
              <div className="flex flex-col gap-1">
                {tags.map((t) => (
                  <Checkbox
                    key={t.id}
                    label={t.name}
                    checked={form.tagIds.includes(t.id)}
                    onChange={(e) => set({ tagIds: e.target.checked ? [...form.tagIds, t.id] : form.tagIds.filter((x) => x !== t.id) })}
                  />
                ))}
              </div>
            </Panel>
            {article && (
              <Panel title="Activity">
                <Timeline label="Article activity" items={article.history.map((h) => ({ label: `v${h.version} · ${h.note}`, meta: `${h.by} · ${formatDateTime(h.at)}` }))} />
              </Panel>
            )}
          </>
        }
      />
      {article && <VersionHistory open={historyOpen} article={article} onClose={() => setHistoryOpen(false)} onRestored={(a) => router.replace(`${section.base}/edit?id=${a.id}&v=${a.version}`)} />}
    </>
  );
}

function RelatedProducts({ value, onChange }) {
  const [q, setQ] = useState('');
  const term = useDebouncedValue(q, 250);
  const results = useResource(() => (term ? blogService.products(term) : Promise.resolve([])), [term]);
  return (
    <Panel title="Related products" description="Linked by SKU. The storefront shows live prices for each customer.">
      {value.length > 0 && (
        <ul className="mb-3 flex flex-col divide-y divide-border">
          {value.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-1">
              <ProductCell name={p.name} sku={p.sku} src={p.imageUrl} className="text-body" />
              <Button variant="ghost" size="sm" icon={X} aria-label={`Remove ${p.name}`} onClick={() => onChange(value.filter((x) => x.id !== p.id))} />
            </li>
          ))}
        </ul>
      )}
      <TextField label="Add a product" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search SKU or product name…" />
      {(results.data ?? []).length > 0 && (
        <ul className="mt-2 flex flex-col rounded-md border border-border">
          {results.data
            .filter((p) => !value.some((v) => v.id === p.id))
            .map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left text-body hover:bg-surface-2"
                  onClick={() => {
                    onChange([...value, p]);
                    setQ('');
                  }}
                >
                  <ProductCell name={p.name} sku={p.sku} src={p.imageUrl} className="py-1.5" />
                </button>
              </li>
            ))}
        </ul>
      )}
    </Panel>
  );
}

function VersionHistory({ open, article, onClose, onRestored }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(null);
  const versions = [...new Map(article.history.map((h) => [h.version, h])).values()];
  return (
    <Dialog open={open} onClose={onClose} size="drawer" title="Version history" description="Restoring makes a new draft. The live version stays until that draft is published.">
      <ul className="flex flex-col divide-y divide-border">
        {versions.map((h) => (
          <li key={h.version} className="flex items-center justify-between gap-3 py-3">
            <div>
              <p className="text-body text-fg">
                v{h.version}
                {h.version === article.version && ' (current)'}
                {h.version === article.liveVersion && ' · live'}
              </p>
              <p className="text-meta text-muted">
                {formatDateTime(h.at)} · {h.by}
              </p>
            </div>
            {h.version !== article.version && (
              <Button
                size="sm"
                variant="secondary"
                loading={busy === h.version}
                onClick={async () => {
                  setBusy(h.version);
                  const a = await blogService.restoreVersion(article.id, h.version);
                  toast({ title: `v${h.version} restored as v${a.version} draft`, tone: 'success' });
                  setBusy(null);
                  onClose();
                  onRestored(a);
                }}
              >
                Restore
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
