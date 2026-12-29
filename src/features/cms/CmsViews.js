'use client';

import { Check, ExternalLink, Pencil, Plus, Save, Send, Trash2 } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { date, mono } from '@/components/screens/cells';
import { ListScreen } from '@/components/screens/ListScreen';
import { ReorderList } from '@/components/screens/ReorderList';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Stacked } from '@/components/ui/DataTable';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { DefinitionList, Panel, Timeline } from '@/components/ui/Panel';
import { ListSkeleton, Skeleton } from '@/components/ui/States';
import { errorMessage } from '@/lib/api/errors';
import { formatDate, formatDateTime, humanize } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { BANNER_PLACEMENTS, cmsService } from '@/lib/services/cms';

const CMS_LINKS = [
  { href: '/cms', label: 'Overview' },
  { href: '/cms/homepage', label: 'Homepage' },
  { href: '/cms/banners', label: 'Banners' },
  { href: '/cms/pages', label: 'Static pages' },
  { href: '/cms/contact', label: 'Contact' },
  { href: '/cms/header-footer', label: 'Header and footer' },
  { href: '/cms/policies', label: 'Policies' },
];

function CmsNav({ current }) {
  return (
    <nav aria-label="Website content" className="mb-5 flex gap-1 overflow-x-auto">
      {CMS_LINKS.map((l) => (
        <Button key={l.href} href={l.href} size="sm" variant={l.href === current ? 'primary' : 'ghost'} aria-current={l.href === current ? 'page' : undefined}>
          {l.label}
        </Button>
      ))}
    </nav>
  );
}

/** Save-in-place helper: busy flag, toast on success, error message on failure. */
function useSaver() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  useLayoutEffect(() => () => setError(null), []);
  const run = async (key, fn, message) => {
    setBusy(key);
    setError(null);
    try {
      const out = await fn();
      if (message) toast({ title: message, tone: 'success' });
      return out ?? true;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { busy, error, run };
}

function FormError({ error, className }) {
  if (!error) return null;
  return (
    <p role="alert" className={`text-body text-danger ${className ?? ''}`}>
      {error}
    </p>
  );
}

const OVERVIEW_CARDS = [
  { id: 'sections', label: 'Homepage sections', value: (d) => d.sections, caption: (d) => `${d.visibleSections} visible · ${d.sections - d.visibleSections} hidden`, href: '/cms/homepage' },
  { id: 'banners', label: 'Promotional banners', value: (d) => d.banners, caption: (d) => `${d.publishedBanners} published`, href: '/cms/banners' },
  { id: 'pages', label: 'Static pages', value: (d) => d.pages, caption: (d) => `${d.draftPages} draft or scheduled`, href: '/cms/pages' },
  { id: 'policies', label: 'Published policies', value: (d) => d.policies, caption: (d) => `${d.policiesDue} due for review`, href: '/cms/policies' },
];

/** CMS overview, design 108. */
export function CmsOverview() {
  const data = useResource(() => cmsService.overview(), []);
  const d = data.data;
  const checks = d
    ? [
        { label: 'Banners missing a mobile image', value: d.missingMobile, href: '/cms/banners' },
        { label: 'Banners missing alt text', value: d.missingAlt, href: '/cms/banners' },
        { label: 'Pages missing SEO details', value: d.missingSeo, href: '/cms/pages?tab=MISSING_SEO' },
        { label: 'Expired banners', value: d.expiredBanners, href: '/cms/banners' },
        { label: 'Policies due for review', value: d.policiesDue, href: '/cms/policies?tab=DUE' },
      ]
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Website content"
        title="Content management"
        description="The storefront's homepage, banners, pages, navigation, contact details and policies."
        actions={
          <Button variant="secondary" icon={ExternalLink} href="/cms/homepage">
            Preview homepage
          </Button>
        }
      />
      <CmsNav current="/cms" />
      <KpiGrid label="Content summary" cards={OVERVIEW_CARDS} data={d} error={data.error} onRetry={data.reload} className="mb-5" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Website status" description="BBEW storefront">
          {d ? (
            <DefinitionList
              items={[
                { label: 'Live homepage', value: `Published ${formatDateTime(d.homepage.publishedAt)} by ${d.homepage.publishedBy}`, wide: true },
                { label: 'Unpublished changes', value: `${d.unpublished} homepage sections` },
                { label: 'Scheduled content', value: `${d.scheduled} items` },
                { label: 'Approval queue', value: `${d.pendingApproval} policies` },
              ]}
            />
          ) : (
            <Skeleton className="h-32" />
          )}
        </Panel>
        <Panel title="Content readiness checks">
          {d ? (
            <ul className="flex flex-col divide-y divide-border">
              {checks.map((c) => (
                <li key={c.label} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-body text-fg">{c.label}</span>
                  {c.value ? (
                    <Button variant="ghost" size="sm" href={c.href}>
                      {c.value} to fix
                    </Button>
                  ) : (
                    <Badge tone="success">All clear</Badge>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Skeleton className="h-40" />
          )}
        </Panel>
      </div>
    </>
  );
}

/** Homepage management, design 109: section order, visibility and settings, draft then publish. */
export function HomepageManager() {
  const data = useResource(() => cmsService.homepage(), []);
  return data.data ? <HomepageEditor key={data.data.publishedAt} initial={data.data} onSaved={data.reload} /> : <ListSkeleton rows={6} />;
}

function HomepageEditor({ initial, onSaved }) {
  const [sections, setSections] = useState(initial.sections);
  const [selected, setSelected] = useState(initial.sections[0]?.id);
  const [device, setDevice] = useState('desktop');
  const { busy, error, run } = useSaver();
  const current = sections.find((x) => x.id === selected);
  const setCurrent = (patch) => setSections((all) => all.map((x) => (x.id === selected ? { ...x, ...patch } : x)));

  const publish = async () => {
    const ok = await run(
      'publish',
      async () => {
        await cmsService.saveHomepage(sections);
        return cmsService.publishHomepage();
      },
      'Homepage published',
    );
    if (ok) onSaved();
  };

  return (
    <>
      <PageHeader
        back={{ href: '/cms', label: 'Back to website content' }}
        eyebrow="Website content"
        title="Homepage management"
        description="Order sections, show or hide them and edit their headings. Changes stay in draft until published."
        actions={
          <>
            <Button variant="secondary" icon={Save} loading={busy === 'draft'} onClick={() => run('draft', () => cmsService.saveHomepage(sections), 'Homepage draft saved')}>
              Save draft
            </Button>
            <Button icon={Send} loading={busy === 'publish'} onClick={publish}>
              Publish changes
            </Button>
          </>
        }
      />
      <CmsNav current="/cms/homepage" />
      <FormError error={error} className="mb-4" />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
        <Panel title="Sections" description={`${sections.filter((x) => x.visible).length} of ${sections.length} visible`} className="lg:col-span-2">
          <ReorderList
            items={sections}
            onChange={setSections}
            label="Homepage sections"
            noun="section"
            selectedId={selected}
            onSelect={setSelected}
            render={(x) => <Stacked main={x.title} detail={`${x.visible ? 'Visible' : 'Hidden'} · ${x.state === 'DRAFT' ? 'Draft' : 'Published'}`} />}
          />
        </Panel>
        <div className="flex flex-col gap-4 lg:col-span-3">
          {current && (
            <Panel title={`Settings · ${current.title}`}>
              <div className="grid gap-4">
                <TextField label="Heading" value={current.heading} onChange={(e) => setCurrent({ heading: e.target.value })} />
                <TextArea label="Summary" rows={2} value={current.summary} onChange={(e) => setCurrent({ summary: e.target.value })} />
                <Checkbox checked={current.visible} onChange={(e) => setCurrent({ visible: e.target.checked })} label="Visible on the homepage" />
              </div>
            </Panel>
          )}
          <Panel
            title="Preview"
            description="Draft order"
            actions={
              <SelectField
                label="Device"
                hideLabel
                size="sm"
                value={device}
                onChange={(e) => setDevice(e.target.value)}
                options={[
                  { value: 'desktop', label: 'Desktop' },
                  { value: 'tablet', label: 'Tablet' },
                  { value: 'mobile', label: 'Mobile' },
                ]}
              />
            }
          >
            <div className={`mx-auto flex w-full flex-col gap-2 rounded-md border border-border bg-surface-2 p-3 ${device === 'mobile' ? 'max-w-xs' : device === 'tablet' ? 'max-w-md' : ''}`}>
              {sections
                .filter((x) => x.visible)
                .map((x) => (
                  <div key={x.id} className={`rounded-sm border p-3 ${x.id === selected ? 'border-primary-border bg-primary-soft' : 'border-border bg-surface'}`}>
                    <p className="text-meta text-muted">{x.title}</p>
                    <p className="text-body text-fg">{x.heading}</p>
                    <p className="text-meta text-subtle">{x.summary}</p>
                  </div>
                ))}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

const PLACEMENT_LABELS = { HOMEPAGE_HERO: 'Homepage hero', HOMEPAGE_PROMO: 'Homepage promo grid', CATEGORY_PAGE: 'Category page', TRADE_ACCOUNT_PAGE: 'Trade account page' };

/** Banner management, design 110. */
export function BannersView() {
  const [editing, setEditing] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  useLayoutEffect(() => () => setEditing(null), []);
  return (
    <>
      <ListScreen
        back={{ href: '/cms', label: 'Back to website content' }}
        id="banners"
        eyebrow="Website content"
        title="Banner management"
        description="Desktop and mobile promotional banners across storefront placements, with scheduling."
        actions={
          <Button icon={Plus} onClick={() => setEditing({ title: '', placement: 'HOMEPAGE_HERO', status: 'DRAFT', link: '', altText: '', startsAt: null, endsAt: null })}>
            Add banner
          </Button>
        }
        tabs={BANNER_PLACEMENTS.map((p) => ({ value: p, label: PLACEMENT_LABELS[p] }))}
        tabLabel="Placement"
        load={cmsService.listBanners}
        counts={cmsService.bannerCounts}
        searchPlaceholder="Search banner title or link…"
        filters={[{ key: 'status', label: 'Status', options: [{ value: 'ALL', label: 'Any status' }, ...['PUBLISHED', 'SCHEDULED', 'DRAFT', 'EXPIRED'].map((s) => ({ value: s, label: humanize(s) }))] }]}
        columns={[
          { key: 'title', header: 'Banner', primary: true, cell: (b) => b.title },
          { key: 'placement', header: 'Placement', mobile: 'subtitle', cell: (b) => `${PLACEMENT_LABELS[b.placement]} · position ${b.position}` },
          {
            key: 'media',
            header: 'Media',
            cell: (b) => (
              <span className="flex flex-wrap gap-1">
                {!b.hasMobileImage && <Badge tone="warning">No mobile image</Badge>}
                {!b.altText && <Badge tone="warning">No alt text</Badge>}
                {b.hasMobileImage && b.altText && <Badge tone="success">Complete</Badge>}
              </span>
            ),
          },
          { key: 'dates', header: 'Schedule', cell: (b) => <Stacked main={formatDate(b.startsAt)} detail={b.endsAt ? `Until ${formatDate(b.endsAt)}` : 'Ongoing'} /> },
          { key: 'status', header: 'Status', mobile: 'end', cell: (b) => <StatusBadge status={b.status} /> },
        ]}
        onRowOpen={setEditing}
        caption="Banners"
        reloadKey={reloadKey}
      />
      {editing && <BannerDialog key={editing.id ?? 'new'} banner={editing} onClose={() => setEditing(null)} onSaved={() => setReloadKey((k) => k + 1)} />}
    </>
  );
}

function BannerDialog({ banner, onClose, onSaved }) {
  const [form, setForm] = useState({ ...banner, startsAt: banner.startsAt?.slice(0, 10) ?? '', endsAt: banner.endsAt?.slice(0, 10) ?? '' });
  const { busy, error, run } = useSaver();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const toIso = (d) => (d ? new Date(d).toISOString() : null);
  const finish = (ok) => {
    if (!ok) return;
    onSaved();
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="drawer"
      title={banner.id ? 'Edit banner' : 'Add banner'}
      footer={
        <>
          {banner.id && (
            <Button variant="ghost" icon={Trash2} loading={busy === 'delete'} onClick={async () => finish(await run('delete', () => cmsService.removeBanner(banner.id), 'Banner deleted'))}>
              Delete
            </Button>
          )}
          <Button
            loading={busy === 'save'}
            disabled={!form.title.trim()}
            onClick={async () => finish(await run('save', () => cmsService.saveBanner({ ...form, startsAt: toIso(form.startsAt), endsAt: toIso(form.endsAt) }), 'Banner saved'))}
          >
            Save banner
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField label="Title" value={form.title} onChange={(e) => set({ title: e.target.value })} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Placement" value={form.placement} onChange={(e) => set({ placement: e.target.value })} options={BANNER_PLACEMENTS.map((p) => ({ value: p, label: PLACEMENT_LABELS[p] }))} />
          <SelectField label="Status" value={form.status} onChange={(e) => set({ status: e.target.value })} options={['DRAFT', 'SCHEDULED', 'PUBLISHED'].map((s) => ({ value: s, label: humanize(s) }))} />
          <TextField label="Starts" type="date" value={form.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
          <TextField label="Ends" type="date" value={form.endsAt} onChange={(e) => set({ endsAt: e.target.value })} hint="Blank: ongoing" />
        </div>
        <TextField label="Link" value={form.link} onChange={(e) => set({ link: e.target.value })} placeholder="/category/lighting" />
        <TextField label="Alt text" value={form.altText} onChange={(e) => set({ altText: e.target.value })} hint="Describes the image for screen readers" />
        <div className="grid gap-2 rounded-md border border-dashed border-border-strong p-4 text-caption text-muted">
          <p>Desktop image 1920 × 600: {form.hasDesktopImage ? 'uploaded' : 'not uploaded'}</p>
          <p>Mobile image 768 × 900: {form.hasMobileImage ? 'uploaded' : 'not uploaded'}</p>
          <p className="text-meta">Image upload arrives with the media API.</p>
        </div>
        <FormError error={error} />
      </div>
    </Dialog>
  );
}

/** Static pages and the About Us builder, design 111. */
export function StaticPagesView() {
  const [editing, setEditing] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  useLayoutEffect(() => () => setEditing(null), []);
  return (
    <>
      <ListScreen
        back={{ href: '/cms', label: 'Back to website content' }}
        id="pages"
        eyebrow="Website content"
        title="Static pages"
        description="Information pages, FAQs, help and SEO details. Checkout and account pages are protected and not listed."
        actions={
          <Button icon={Plus} onClick={() => setEditing({ title: '', slug: '', template: 'STANDARD', status: 'DRAFT', seoTitle: '', seoDescription: '', body: '', blocks: [] })}>
            Create page
          </Button>
        }
        tabs={[
          { value: 'PUBLISHED', label: 'Published' },
          { value: 'DRAFT', label: 'Draft or scheduled' },
          { value: 'MISSING_SEO', label: 'Missing SEO' },
        ]}
        tabLabel="Page state"
        load={cmsService.listPages}
        counts={cmsService.pageCounts}
        searchPlaceholder="Search page title or URL…"
        columns={[
          { key: 'title', header: 'Page', primary: true, cell: (p) => p.title },
          { key: 'slug', header: 'URL', mobile: 'subtitle', cell: (p) => mono(`/${p.slug}`) },
          { key: 'template', header: 'Template', cell: (p) => humanize(p.template) },
          { key: 'seo', header: 'SEO', cell: (p) => (p.seoTitle && p.seoDescription ? <Badge tone="success">Complete</Badge> : <Badge tone="warning">Missing</Badge>) },
          { key: 'updated', header: 'Updated', cell: (p) => <Stacked main={formatDate(p.updatedAt)} detail={p.updatedBy} /> },
          { key: 'status', header: 'Status', mobile: 'end', cell: (p) => <StatusBadge status={p.status} /> },
        ]}
        onRowOpen={setEditing}
        caption="Static pages"
        reloadKey={reloadKey}
      />
      {editing && <PageDialog key={editing.id ?? 'new'} page={editing} onClose={() => setEditing(null)} onSaved={() => setReloadKey((k) => k + 1)} />}
    </>
  );
}

const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

function PageDialog({ page, onClose, onSaved }) {
  const [form, setForm] = useState(page);
  const { busy, error, run } = useSaver();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const save = async (status) => {
    const ok = await run(status, () => cmsService.savePage({ ...form, status, slug: form.slug || slugify(form.title) }), status === 'PUBLISHED' ? 'Page published' : 'Draft saved');
    if (ok) {
      onSaved();
      onClose();
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="drawer-lg"
      title={page.id ? `Edit page · ${page.title}` : 'Create page'}
      footer={
        <>
          <Button variant="secondary" icon={Save} loading={busy === 'DRAFT'} disabled={!form.title.trim()} onClick={() => save('DRAFT')}>
            Save draft
          </Button>
          <Button icon={Send} loading={busy === 'PUBLISHED'} disabled={!form.title.trim()} onClick={() => save('PUBLISHED')}>
            Publish
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField label="Page title" value={form.title} onChange={(e) => set({ title: e.target.value })} />
          <TextField label="URL slug" value={form.slug} onChange={(e) => set({ slug: e.target.value })} hint="Blank: made from the title" />
        </div>
        {form.template === 'ABOUT_BUILDER' ? (
          <div>
            <h3 className="mb-2 text-h5 text-fg">About Us blocks</h3>
            <ReorderList items={form.blocks} onChange={(blocks) => set({ blocks })} label="About Us blocks" noun="block" render={(b) => <span className="text-body">{b.title}</span>} />
            <p className="mt-2 text-meta text-muted">Company figures and accreditations need approval before they go live.</p>
          </div>
        ) : (
          <TextArea label="Page content" rows={8} value={form.body} onChange={(e) => set({ body: e.target.value })} />
        )}
        <fieldset className="grid gap-4 rounded-md border border-border p-4">
          <legend className="px-1 text-body font-semibold text-fg">Search engine details</legend>
          <TextField label="SEO title" value={form.seoTitle} onChange={(e) => set({ seoTitle: e.target.value })} hint={`${form.seoTitle.length} of 60 characters`} />
          <TextArea label="Meta description" rows={2} value={form.seoDescription} onChange={(e) => set({ seoDescription: e.target.value })} hint={`${form.seoDescription.length} of 160 characters`} />
        </fieldset>
        <FormError error={error} />
      </div>
    </Dialog>
  );
}

/** Contact information, design 112. Shared with Settings → Contact (`embedded` hides the CMS links). */
export function ContactInfoView({ embedded = false }) {
  const data = useResource(() => cmsService.contact(), []);
  const [editing, setEditing] = useState(false);
  useLayoutEffect(() => () => setEditing(false), []);
  const c = data.data;
  return (
    <>
      <PageHeader
        back={embedded ? { href: '/settings', label: 'Back to settings' } : { href: '/cms', label: 'Back to website content' }}
        eyebrow={embedded ? 'Settings' : 'Website content'}
        title="Contact information"
        description="Business contact details shown on the website. Changing them does not alter past invoices or orders."
        actions={
          <Button icon={Pencil} disabled={!c} onClick={() => setEditing(true)}>
            Edit contact information
          </Button>
        }
      />
      {!embedded && <CmsNav current="/cms/contact" />}
      {!c ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Panel title="Business and support channels">
            <DefinitionList
              columns={1}
              items={[
                { label: 'Registered business name', value: c.businessName },
                { label: 'Company and VAT registration', value: `Co. ${c.companyNumber} · VAT ${c.vatNumber}` },
                { label: 'Customer support', value: `${c.supportEmail} · ${c.supportPhone}` },
                { label: 'Trade account support', value: `${c.tradeEmail} · ${c.tradePhone}` },
                { label: 'Last updated', value: `${formatDateTime(c.updatedAt)} by ${c.updatedBy}` },
              ]}
            />
          </Panel>
          <Panel title="Opening hours" description="Europe/London">
            <DefinitionList columns={1} items={c.hours.map((h) => ({ label: h.days, value: h.hours }))} />
          </Panel>
          <Panel title="Public business locations">
            <ul className="flex flex-col gap-3">
              {c.locations.map((l) => (
                <li key={l.id}>
                  <p className="flex flex-wrap items-center gap-2 text-body text-fg">
                    {l.name} {l.primary && <Badge tone="info">Primary</Badge>}
                  </p>
                  <p className="text-caption text-muted">{l.address}</p>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Social media channels">
            <ul className="flex flex-col gap-2">
              {c.social.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 text-body">
                  <span>{s.network}</span>
                  <Badge tone={s.visible ? 'success' : 'neutral'}>{s.visible ? 'Visible' : 'Hidden'}</Badge>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
      {c && editing && <ContactDialog contact={c} onClose={() => setEditing(false)} onSaved={data.reload} />}
    </>
  );
}

const CONTACT_FIELDS = [
  ['businessName', 'Registered business name'],
  ['supportEmail', 'Support email'],
  ['supportPhone', 'Support phone'],
  ['tradeEmail', 'Trade email'],
  ['tradePhone', 'Trade phone'],
];

function ContactDialog({ contact, onClose, onSaved }) {
  const [form, setForm] = useState(contact);
  return (
    <ActionDialog
      open
      onClose={onClose}
      size="drawer"
      title="Edit contact information"
      description="Updates the website header, footer, Contact Us and Trade pages."
      confirmLabel="Save changes"
      onConfirm={async () => {
        await cmsService.saveContact(form);
        onSaved();
      }}
      successMessage="Contact information saved"
    >
      {CONTACT_FIELDS.map(([key, label]) => (
        <TextField key={key} label={label} value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
      ))}
      {form.hours.map((h, i) => (
        <TextField
          key={h.days}
          label={`Hours: ${h.days}`}
          value={h.hours}
          onChange={(e) => setForm((f) => ({ ...f, hours: f.hours.map((x, j) => (j === i ? { ...x, hours: e.target.value } : x)) }))}
        />
      ))}
    </ActionDialog>
  );
}

/** Header and footer, design 113. */
export function HeaderFooterView() {
  const data = useResource(() => cmsService.navigation(), []);
  return data.data ? <NavEditor key={data.data.updatedAt} initial={data.data} onSaved={data.reload} /> : <ListSkeleton rows={6} />;
}

function NavEditor({ initial, onSaved }) {
  const [menu, setMenu] = useState(initial.menu);
  const [footer, setFooter] = useState(initial.footer);
  const [adding, setAdding] = useState(false);
  const { busy, error, run } = useSaver();
  useLayoutEffect(() => () => setAdding(false), []);
  const save = async (publish) => {
    const ok = await run(publish ? 'publish' : 'draft', () => cmsService.saveNavigation({ menu, footer }, { publish }), publish ? 'Header and footer published' : 'Draft saved');
    if (ok) onSaved();
  };
  return (
    <>
      <PageHeader
        back={{ href: '/cms', label: 'Back to website content' }}
        eyebrow="Website content"
        title="Header and footer"
        description="Main navigation, category mega menu, mobile drawer and the five-column footer. Links use existing category and page IDs."
        actions={
          <>
            <Button variant="secondary" icon={Save} loading={busy === 'draft'} onClick={() => save(false)}>
              Save draft
            </Button>
            <Button icon={Send} loading={busy === 'publish'} onClick={() => save(true)}>
              Publish changes
            </Button>
          </>
        }
      />
      <CmsNav current="/cms/header-footer" />
      <FormError error={error} className="mb-4" />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel
          title="Main navigation"
          description={initial.state === 'DRAFT' ? 'Draft' : 'Published'}
          actions={
            <Button variant="ghost" size="sm" icon={Plus} onClick={() => setAdding(true)}>
              Add menu item
            </Button>
          }
        >
          <ReorderList items={menu} onChange={setMenu} label="Main navigation" noun="menu item" render={(m) => <Stacked main={m.label} detail={`${humanize(m.kind)} · ${m.target}`} />} />
        </Panel>
        <Panel title="Footer (5 columns)">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {footer.map((col, i) => (
              <div key={col.id} className="rounded-md border border-border p-3">
                <TextField label={`Column ${i + 1} title`} value={col.title} onChange={(e) => setFooter((f) => f.map((c) => (c.id === col.id ? { ...c, title: e.target.value } : c)))} />
                <p className="mt-2 text-meta text-muted">{col.links.join(' · ')}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <AddMenuItemDialog open={adding} onClose={() => setAdding(false)} onAdd={(item) => setMenu((m) => [...m, item])} />
    </>
  );
}

function AddMenuItemDialog({ open, onClose, onAdd }) {
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('');
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Add menu item"
      confirmLabel="Add item"
      onConfirm={() => {
        if (!label.trim() || !target.trim()) throw new Error('Enter a label and a link.');
        onAdd({ id: `m-${label}-${target}`, label: label.trim(), kind: 'PAGE', target: target.trim(), visible: true });
        setLabel('');
        setTarget('');
      }}
    >
      <TextField label="Label" value={label} onChange={(e) => setLabel(e.target.value)} />
      <TextField label="Link (page or category)" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="/category/lighting" />
    </ActionDialog>
  );
}

/** Policies and content, design 114. */
export function PoliciesView() {
  const [open, setOpen] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  useLayoutEffect(() => () => setOpen(null), []);
  return (
    <>
      <ListScreen
        back={{ href: '/cms', label: 'Back to website content' }}
        id="policies"
        eyebrow="Website content"
        title="Policies and content"
        description="Terms, privacy, cookie, delivery and returns policies with versions and approval. Earlier versions customers accepted are kept."
        tabs={[
          { value: 'PUBLISHED', label: 'Published' },
          { value: 'PENDING_APPROVAL', label: 'Pending approval' },
          { value: 'DRAFT', label: 'Draft' },
          { value: 'DUE', label: 'Due for review' },
        ]}
        tabLabel="Policy state"
        load={cmsService.listPolicies}
        counts={cmsService.policyCounts}
        searchPlaceholder="Search policy title or category…"
        columns={[
          { key: 'title', header: 'Policy', primary: true, cell: (p) => p.title },
          { key: 'category', header: 'Category', mobile: 'subtitle', cell: (p) => humanize(p.category) },
          { key: 'version', header: 'Version', cell: (p) => `v${p.version}` },
          { key: 'effective', header: 'Effective', cell: (p) => date(p.effectiveAt) },
          { key: 'review', header: 'Next review', cell: (p) => date(p.nextReviewAt) },
          { key: 'status', header: 'Status', mobile: 'end', cell: (p) => <StatusBadge status={p.status} /> },
        ]}
        onRowOpen={setOpen}
        caption="Policies"
        reloadKey={reloadKey}
      />
      {open && (
        <PolicyDialog
          key={open.id + open.version + open.status}
          policy={open}
          onClose={() => setOpen(null)}
          onSaved={async () => {
            setReloadKey((k) => k + 1);
            setOpen(await cmsService.getPolicy(open.id));
          }}
        />
      )}
    </>
  );
}

function PolicyDialog({ policy: p, onClose, onSaved }) {
  const [body, setBody] = useState(p.body);
  const [note, setNote] = useState('');
  const [major, setMajor] = useState(false);
  const { busy, error, run } = useSaver();
  return (
    <Dialog
      open
      onClose={onClose}
      size="drawer-lg"
      title={`${p.title} · v${p.version}`}
      description={p.requiresAcceptance ? 'Customers accept this policy. A major version asks them to accept again.' : undefined}
      footer={
        <>
          {p.status === 'PENDING_APPROVAL' && (
            <Button
              variant="secondary"
              icon={Check}
              loading={busy === 'approve'}
              onClick={async () => {
                if (await run('approve', () => cmsService.approvePolicy(p.id), 'Policy approved and published')) onSaved();
              }}
            >
              Approve and publish
            </Button>
          )}
          <Button
            icon={Send}
            loading={busy === 'revise'}
            disabled={body === p.body || !note.trim()}
            onClick={async () => {
              if (await run('revise', () => cmsService.revisePolicy(p.id, { body, note, major }), 'New version submitted for approval')) onSaved();
            }}
          >
            Submit new version
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge status={p.status} />
          <Badge tone="neutral">Effective {formatDate(p.effectiveAt)}</Badge>
        </div>
        <TextArea label="Policy wording" rows={10} value={body} onChange={(e) => setBody(e.target.value)} />
        <TextField label="What changed?" value={note} onChange={(e) => setNote(e.target.value)} />
        <Checkbox checked={major} onChange={(e) => setMajor(e.target.checked)} label="Major change (customers accept again)" />
        <FormError error={error} />
        <div>
          <h3 className="mb-2 text-h5 text-fg">Version history</h3>
          <Timeline label="Policy versions" items={p.history.map((h) => ({ label: `v${h.version}`, detail: h.note, meta: `${formatDateTime(h.at)} · ${h.by}` }))} />
        </div>
      </div>
    </Dialog>
  );
}
