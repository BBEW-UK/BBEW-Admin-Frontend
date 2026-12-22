'use client';

import { BellRing, Plus, Save, Trash2 } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { COMPANY } from '@/components/screens/DocumentSheet';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { DataTable, Stacked } from '@/components/ui/DataTable';
import { SelectField, TextField } from '@/components/ui/Field';
import { KpiGrid } from '@/components/ui/KpiCards';
import { Panel, TotalsList } from '@/components/ui/Panel';
import { ListSkeleton, Skeleton } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage } from '@/lib/api/errors';
import { formatDateTime, formatInteger, formatMoney } from '@/lib/format';
import { ContactInfoView } from '@/features/cms/CmsViews';
import { useResource } from '@/lib/hooks/useResource';
import { taxonomyService, productsService } from '@/lib/services/catalogue';
import { governanceService } from '@/lib/services/governance';
import { settingsService } from '@/lib/services/settings';

const LINKS = [
  { href: '/settings', label: 'My account' },
  { href: '/settings/general', label: 'General' },
  { href: '/settings/business', label: 'Business' },
  { href: '/settings/contact', label: 'Contact' },
  { href: '/settings/sub-admins', label: 'Sub-admins' },
  { href: '/settings/products', label: 'Products' },
  { href: '/settings/categories', label: 'Categories' },
  { href: '/settings/vat-delivery', label: 'VAT and delivery' },
  { href: '/settings/notifications', label: 'Notifications' },
];

/** Section links for the settings screens (designs 143–152). */
export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings" className="mb-5 flex gap-1 overflow-x-auto">
      {LINKS.map((l) => (
        <Button key={l.href} href={l.href} size="sm" variant={pathname === l.href ? 'primary' : 'ghost'} aria-current={pathname === l.href ? 'page' : undefined}>
          {l.label}
        </Button>
      ))}
    </nav>
  );
}

/** Load → edit → save, with the error shown above the form. */
function useSettingsForm(load, save, message) {
  const { toast } = useToast();
  const data = useResource(load, []);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useLayoutEffect(() => () => setError(null), []);
  const form = draft ?? data.data;
  const set = (patch) => setDraft((d) => ({ ...(d ?? data.data), ...(typeof patch === 'function' ? patch(d ?? data.data) : patch) }));
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await save(form);
      setDraft(saved ?? null);
      toast({ title: message, tone: 'success' });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return { form, set, submit, busy, error, loading: !data.data };
}

function FormError({ error }) {
  if (!error) return null;
  return (
    <p role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger-soft p-3 text-body text-fg">
      {error}
    </p>
  );
}

function SaveButton({ busy, onClick, children }) {
  return (
    <Button icon={Save} loading={busy} onClick={onClick}>
      {children}
    </Button>
  );
}

// --------------------------------------------------------------------------- general (143)

const LANGUAGES = [{ value: 'en-GB', label: 'English (United Kingdom)' }];

export function GeneralSettings() {
  const f = useSettingsForm(settingsService.general, settingsService.saveGeneral, 'General settings saved');
  return (
    <>
      <SettingsNav />
      <PageHeader back={{ href: '/settings', label: 'Back to settings' }} eyebrow="Settings" title="General settings" description="Website identity and regional formats. Storefront colours and fonts are set by the storefront's own theme." actions={<SaveButton busy={f.busy} onClick={f.submit}>Save changes</SaveButton>} />
      <FormError error={f.error} />
      {f.loading ? (
        <ListSkeleton rows={5} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel title="Website identity" description={`Updated ${formatDateTime(f.form.updatedAt)} by ${f.form.updatedBy}`}>
            <div className="grid gap-4">
              <TextField label="Website name" value={f.form.websiteName} onChange={(e) => f.set({ websiteName: e.target.value })} />
              <TextField label="Business display name" value={f.form.displayName} onChange={(e) => f.set({ displayName: e.target.value })} />
              <TextField label="Website address" type="url" value={f.form.websiteUrl} onChange={(e) => f.set({ websiteUrl: e.target.value })} />
              <Checkbox checked={f.form.maintenanceMode} onChange={(e) => f.set({ maintenanceMode: e.target.checked })} label="Maintenance mode" description="Shows a holding page to customers. Signed-in staff still see the storefront." />
            </div>
          </Panel>
          <Panel title="Language and region">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Storefront language" value={f.form.storefrontLanguage} onChange={(e) => f.set({ storefrontLanguage: e.target.value })} options={LANGUAGES} />
              <SelectField label="Admin language" value={f.form.adminLanguage} onChange={(e) => f.set({ adminLanguage: e.target.value })} options={LANGUAGES} />
              <TextField label="Time zone" value={f.form.timeZone} readOnly hint="All dates use UK time" />
              <TextField label="Currency" value="Pound sterling (GBP)" readOnly />
              <TextField label="Date format" value="DD/MM/YYYY" readOnly />
            </div>
          </Panel>
          <Panel title="Logos and favicon" className="lg:col-span-2">
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {f.form.assets.map((a) => (
                <li key={a.id} className="rounded-md border border-dashed border-border-strong p-4">
                  <p className="text-body text-fg">{a.label}</p>
                  <p className="text-meta text-muted">{a.size}</p>
                  <Badge tone={a.file ? 'success' : 'warning'}>{a.file ? 'Uploaded' : 'Not uploaded yet'}</Badge>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-caption text-muted">Uploads arrive with the media API. BBEW has not supplied the logo files yet.</p>
          </Panel>
        </div>
      )}
    </>
  );
}

// --------------------------------------------------------------------------- business (144)

const BUSINESS_TYPES = [
  { value: 'LIMITED_COMPANY', label: 'Limited company' },
  { value: 'LLP', label: 'Limited liability partnership' },
  { value: 'SOLE_TRADER', label: 'Sole trader' },
];
const VAT_STATUSES = [
  { value: 'REGISTERED', label: 'VAT registered' },
  { value: 'NOT_REGISTERED', label: 'Not VAT registered' },
  { value: 'PENDING', label: 'Registration pending' },
];

export function BusinessSettings() {
  const f = useSettingsForm(settingsService.business, settingsService.saveBusiness, 'Business information saved');
  return (
    <>
      <SettingsNav />
      <PageHeader back={{ href: '/settings', label: 'Back to settings' }} eyebrow="Settings" title="Business information" description="Legal identity printed on invoices, quotations and credit notes. Changes apply to new documents only." actions={<SaveButton busy={f.busy} onClick={f.submit}>Save business information</SaveButton>} />
      <FormError error={f.error} />
      {f.loading ? (
        <ListSkeleton rows={5} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel title="Legal identity">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Legal company name" value={f.form.legalName} onChange={(e) => f.set({ legalName: e.target.value })} className="sm:col-span-2" />
              <TextField label="Trading name" value={f.form.tradingName} onChange={(e) => f.set({ tradingName: e.target.value })} />
              <SelectField label="Business type" value={f.form.businessType} onChange={(e) => f.set({ businessType: e.target.value })} options={BUSINESS_TYPES} />
              <TextField label="Company number" value={f.form.companyNumber} onChange={(e) => f.set({ companyNumber: e.target.value })} />
              <TextField label="Accounts email" type="email" value={f.form.accountsEmail} onChange={(e) => f.set({ accountsEmail: e.target.value })} />
              <TextField label="Registered office" value={f.form.registeredAddress} onChange={(e) => f.set({ registeredAddress: e.target.value })} className="sm:col-span-2" />
              <TextField label="Postcode" value={f.form.postcode} onChange={(e) => f.set({ postcode: e.target.value })} />
              <TextField label="Country" value={f.form.country} readOnly />
            </div>
          </Panel>
          <div className="flex flex-col gap-4">
            <Panel title="VAT registration">
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField label="VAT status" value={f.form.vatStatus} onChange={(e) => f.set({ vatStatus: e.target.value })} options={VAT_STATUSES} />
                <TextField label="UK VAT number" value={f.form.vatNumber} onChange={(e) => f.set({ vatNumber: e.target.value })} disabled={f.form.vatStatus !== 'REGISTERED'} />
              </div>
              <ul className="mt-4 flex flex-col gap-2">
                {f.form.documents.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 text-body">
                    <Stacked main={d.name} detail={d.kind} />
                    <Badge tone={d.verified ? 'success' : 'warning'}>{d.verified ? 'Verified' : 'Not verified'}</Badge>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Document header preview" description="Future invoices, quotations and credit notes">
              <div className="rounded-md border border-border bg-surface-2 p-4 font-document text-body text-fg">
                <p className="text-body font-medium">{f.form.legalName}</p>
                <p className="text-muted">
                  {f.form.registeredAddress}, {f.form.postcode}, {f.form.country}
                </p>
                <p className="text-muted">
                  Company no. {f.form.companyNumber}
                  {f.form.vatStatus === 'REGISTERED' && ` · VAT reg ${f.form.vatNumber}`}
                </p>
                <p className="text-muted">{f.form.accountsEmail}</p>
              </div>
              {f.form.legalName !== COMPANY.name && <p className="mt-2 text-meta text-muted">Issued documents keep the details they were issued with.</p>}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}

// --------------------------------------------------------------------------- contact (145)

/** Contact settings, design 145: the same record as Website content → Contact. */
export function ContactSettings() {
  return (
    <>
      <SettingsNav />
      <ContactInfoView embedded />
    </>
  );
}

// --------------------------------------------------------------------------- sub-admins (147)

const SUB_ADMIN_CARDS = [
  { id: 'total', label: 'Staff users', value: (d) => d.length },
  { id: 'active', label: 'Active', tone: 'accent', value: (d) => d.filter((p) => !p.suspended && !p.invitationPending).length },
  { id: 'invited', label: 'Invitation pending', value: (d) => d.filter((p) => p.invitationPending).length },
  { id: 'mfa', label: 'Two-step sign-in set up', tone: 'signature', value: (d) => d.filter((p) => p.mfa === 'ENABLED').length, caption: (d) => `${d.filter((p) => p.mfa !== 'ENABLED').length} still to set up` },
];

/** Sub-admin settings, design 147: a summary of staff access with links to manage it. */
export function SubAdminSettings() {
  const list = useResource(() => governanceService.listSecurity(), []);
  return (
    <>
      <SettingsNav />
      <PageHeader
        back={{ href: '/settings', label: 'Back to settings' }}
        eyebrow="Settings"
        title="Sub-admins"
        description="Everyone with admin access. The last active owner can never be suspended or lose the owner role."
        actions={
          <>
            <Button variant="secondary" href="/roles">
              Roles
            </Button>
            <Button icon={Plus} href="/staff">
              Invite or assign
            </Button>
          </>
        }
      />
      <KpiGrid label="Sub-admin summary" cards={SUB_ADMIN_CARDS} data={list.data} className="mb-5" />
      <DataTable
        caption="Sub-admins"
        rows={list.data}
        error={list.error}
        onRetry={list.reload}
        rowHref={(p) => `/admin-profile?id=${p.id}`}
        columns={[
          { key: 'name', header: 'Administrator', primary: true, cell: (p) => <Stacked main={p.name} detail={p.email} /> },
          { key: 'roles', header: 'Roles', mobile: 'subtitle', cell: (p) => p.roles.filter((r) => r.active).map((r) => r.name).join(', ') || 'No role' },
          { key: 'status', header: 'Account', mobile: 'end', cell: (p) => (p.invitationPending ? <Badge tone="info">Invitation pending</Badge> : p.suspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="success">{p.isOwner ? 'Active (protected)' : 'Active'}</Badge>) },
          { key: 'mfa', header: 'Two-step sign-in', cell: (p) => <Badge tone={p.mfa === 'ENABLED' ? 'success' : 'warning'}>{p.mfa === 'ENABLED' ? 'Enabled' : 'Set-up needed'}</Badge> },
          { key: 'login', header: 'Last sign-in', cell: (p) => (p.lastLoginAt ? formatDateTime(p.lastLoginAt) : 'Never') },
        ]}
      />
    </>
  );
}

// --------------------------------------------------------------------------- products (149)

const DATA_TYPE_LABELS = { TEXT: 'Text', NUMBER: 'Measurement', BOOLEAN: 'Yes or no', OPTION: 'Single choice', OPTIONS: 'Multiple choice' };

export function ProductSettings() {
  const f = useSettingsForm(settingsService.products, settingsService.saveProducts, 'Product settings saved');
  const summary = useResource(() => productsService.summary(), []);
  const attributes = useResource(() => taxonomyService.listAttributes(), []);
  const preview = useResource(() => (f.form ? settingsService.previewSku(f.form) : Promise.resolve(null)), [f.form?.skuPrefix, f.form?.skuSeparator, f.form?.skuDigits, f.form?.includeCategoryCode, f.form?.variantSuffix]);
  return (
    <>
      <SettingsNav />
      <PageHeader back={{ href: '/settings', label: 'Back to settings' }} eyebrow="Settings" title="Product settings" description="SKU rules and catalogue defaults. Specifications are managed in Catalogue setup." actions={<SaveButton busy={f.busy} onClick={f.submit}>Save product settings</SaveButton>} />
      <KpiGrid
        label="Catalogue figures"
        data={summary.data}
        error={summary.error}
        className="mb-5"
        cards={[
          { id: 'total', label: 'Products', tone: 'accent', value: (d) => d.total, caption: (d) => `Capacity ${formatInteger(d.capacity)}` },
          { id: 'published', label: 'Published', value: (d) => d.published },
          { id: 'draft', label: 'Drafts', value: (d) => d.draft },
          { id: 'attributes', label: 'Specifications', tone: 'signature', value: () => attributes.data?.length ?? null, href: '/catalogue-setup' },
        ]}
      />
      <FormError error={f.error} />
      {f.loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel title="SKU rules" description="Existing SKUs are never changed when these rules change.">
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField label="Prefix" value={f.form.skuPrefix} onChange={(e) => f.set({ skuPrefix: e.target.value.toUpperCase() })} />
              <SelectField label="Separator" value={f.form.skuSeparator} onChange={(e) => f.set({ skuSeparator: e.target.value })} options={[{ value: '-', label: 'Hyphen (-)' }, { value: '_', label: 'Underscore (_)' }, { value: '', label: 'None' }]} />
              <SelectField label="Number digits" value={String(f.form.skuDigits)} onChange={(e) => f.set({ skuDigits: Number(e.target.value) })} options={['3', '4', '5', '6'].map((v) => ({ value: v, label: v }))} />
            </div>
            <div className="mt-4 flex flex-col gap-1">
              <Checkbox checked={f.form.includeCategoryCode} onChange={(e) => f.set({ includeCategoryCode: e.target.checked })} label="Include a category code" />
              <Checkbox checked={f.form.variantSuffix} onChange={(e) => f.set({ variantSuffix: e.target.checked })} label="Add a suffix for sub-products (colour, size)" />
              <Checkbox checked={f.form.requireMpn} onChange={(e) => f.set({ requireMpn: e.target.checked })} label="Require the manufacturer part number" />
            </div>
            <p className="mt-4 rounded-md border border-border bg-surface-2 p-3 font-mono text-body text-fg" aria-live="polite">
              {preview.data ? `${preview.data.example} · ${preview.data.variantExample}` : '…'}
            </p>
          </Panel>
          <Panel title="Defaults">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Low stock alert at" type="number" min={0} value={f.form.lowStockDefault} onChange={(e) => f.set({ lowStockDefault: Number(e.target.value) })} hint="Units, unless a product sets its own" />
              <TextField label="Images per product" type="number" min={1} max={20} value={f.form.maxImages} onChange={(e) => f.set({ maxImages: Number(e.target.value) })} />
              <TextField label="Product image size" value={f.form.imageSize} onChange={(e) => f.set({ imageSize: e.target.value })} />
            </div>
          </Panel>
          <Panel
            title="Specifications"
            description="Filterable values such as wattage and IP rating"
            className="lg:col-span-2"
            actions={
              <Button variant="secondary" size="sm" href="/catalogue-setup">
                Manage specifications
              </Button>
            }
          >
            <DataTable
              caption="Product specifications"
              rows={attributes.data}
              error={attributes.error}
              minWidth="32rem"
              columns={[
                { key: 'name', header: 'Specification', primary: true, cell: (a) => <Stacked main={a.name} detail={a.code} /> },
                { key: 'type', header: 'Type', mobile: 'subtitle', cell: (a) => DATA_TYPE_LABELS[a.dataType] ?? a.dataType },
                { key: 'unit', header: 'Unit', cell: (a) => a.unit ?? '—' },
                { key: 'options', header: 'Choices', align: 'right', cell: (a) => a.options.length || '—' },
              ]}
            />
          </Panel>
        </div>
      )}
    </>
  );
}

// --------------------------------------------------------------------------- categories (150)

function countTree(nodes, depth = 0, acc = { main: 0, sub: 0, nested: 0 }) {
  for (const n of nodes) {
    if (depth === 0) acc.main += 1;
    else if (depth === 1) acc.sub += 1;
    else acc.nested += 1;
    countTree(n.children ?? [], depth + 1, acc);
  }
  return acc;
}

export function CategorySettings() {
  const f = useSettingsForm(settingsService.categories, settingsService.saveCategories, 'Category settings saved');
  const tree = useResource(() => taxonomyService.listCategories(), []);
  const counts = tree.data ? countTree(tree.data) : null;
  return (
    <>
      <SettingsNav />
      <PageHeader back={{ href: '/settings', label: 'Back to settings' }} eyebrow="Settings" title="Category settings" description="Hierarchy rules and image standards for product categories." actions={<SaveButton busy={f.busy} onClick={f.submit}>Save category settings</SaveButton>} />
      <KpiGrid
        label="Category figures"
        data={counts}
        error={tree.error}
        className="mb-5"
        cards={[
          { id: 'total', label: 'Categories', tone: 'accent', value: (d) => d.main + d.sub + d.nested, href: '/categories' },
          { id: 'main', label: 'Main categories', value: (d) => d.main },
          { id: 'sub', label: 'Subcategories', value: (d) => d.sub },
          { id: 'nested', label: 'Nested categories', tone: 'signature', value: (d) => d.nested },
        ]}
      />
      <FormError error={f.error} />
      {f.loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel title="Hierarchy and images">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label="Levels" value={String(f.form.maxDepth)} onChange={(e) => f.set({ maxDepth: Number(e.target.value) })} options={[{ value: '2', label: 'Main and subcategory' }, { value: '3', label: 'Main, sub and nested' }]} />
              <TextField label="Category image size" value={f.form.imageSize} onChange={(e) => f.set({ imageSize: e.target.value })} />
              <TextField label="Category banner size" value={f.form.bannerSize} onChange={(e) => f.set({ bannerSize: e.target.value })} />
            </div>
            <div className="mt-4 flex flex-col gap-1">
              <Checkbox checked={f.form.preventCircular} disabled label="Prevent a category being moved under itself" description="Always on" />
              <Checkbox checked={f.form.blockDeleteWhenUsed} disabled label="Block deleting categories that hold products" description="Always on" />
              <Checkbox checked={f.form.showEmptyCategories} onChange={(e) => f.set({ showEmptyCategories: e.target.checked })} label="Show empty categories on the storefront" />
            </div>
          </Panel>
          <Panel
            title="Hierarchy preview"
            actions={
              <Button variant="ghost" size="sm" href="/categories">
                Edit categories
              </Button>
            }
          >
            {tree.data ? (
              <ul className="flex flex-col gap-2 text-body">
                {tree.data.map((c) => (
                  <li key={c.id}>
                    <span className="text-fg">
                      {c.name} <span className="text-muted">({c.productCount} products)</span>
                    </span>
                    {c.children?.length > 0 && (
                      <ul className="mt-1 ml-4 border-l border-border pl-3 text-muted">
                        {c.children.map((x) => (
                          <li key={x.id}>
                            {x.name} ({x.productCount}){x.children?.length ? ` › ${x.children.map((y) => y.name).join(', ')}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Skeleton className="h-48" />
            )}
          </Panel>
        </div>
      )}
    </>
  );
}

// --------------------------------------------------------------------------- VAT and delivery (151)

export function VatDeliverySettings() {
  const [view, setView] = useState('vat');
  const f = useSettingsForm(settingsService.vatDelivery, settingsService.saveVatDelivery, 'VAT and delivery saved');
  const [example, setExample] = useState({ price: '100.00', discountPercent: '10', rateId: 'STANDARD' });
  const preview = useResource(() => settingsService.vatPreview(example), [example.price, example.discountPercent, example.rateId]);
  const [adding, setAdding] = useState(false);
  useLayoutEffect(() => () => setAdding(false), []);
  const setZone = (id, patch) => f.set((cur) => ({ zones: cur.zones.map((z) => (z.id === id ? { ...z, ...patch } : z)) }));
  const p = preview.data;
  return (
    <>
      <SettingsNav />
      <PageHeader back={{ href: '/settings', label: 'Back to settings' }} eyebrow="Settings" title="VAT and delivery" description="UK VAT treatments and UK-to-UK delivery charges. International delivery is off." actions={<SaveButton busy={f.busy} onClick={f.submit}>Save VAT and delivery</SaveButton>} />
      <Tabs
        tabs={[
          { value: 'vat', label: 'VAT' },
          { value: 'delivery', label: 'Delivery (UK only)' },
        ]}
        value={view}
        onChange={setView}
        ariaLabel="VAT or delivery"
        className="mb-4"
      />
      <FormError error={f.error} />
      {f.loading ? (
        <ListSkeleton rows={4} />
      ) : view === 'vat' ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel title="VAT treatments" description="Rates are set by HMRC; products choose a treatment.">
            <DataTable
              caption="VAT treatments"
              rows={f.form.vat}
              minWidth="24rem"
              columns={[
                { key: 'label', header: 'Treatment', primary: true, cell: (v) => v.label },
                { key: 'rate', header: 'Rate', align: 'right', cell: (v) => `${v.rate}%` },
                { key: 'status', header: 'Status', mobile: 'end', cell: (v) => <Badge tone={v.status === 'DEFAULT' ? 'primary' : 'neutral'}>{v.status === 'DEFAULT' ? 'Default' : 'Active'}</Badge> },
              ]}
            />
          </Panel>
          <Panel title="VAT example" description="Discounts come off before VAT">
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <TextField label="Price ex VAT (£)" inputMode="decimal" value={example.price} onChange={(e) => setExample((x) => ({ ...x, price: e.target.value }))} />
              <TextField label="Discount (%)" inputMode="decimal" value={example.discountPercent} onChange={(e) => setExample((x) => ({ ...x, discountPercent: e.target.value }))} />
              <SelectField label="Treatment" value={example.rateId} onChange={(e) => setExample((x) => ({ ...x, rateId: e.target.value }))} options={f.form.vat.map((v) => ({ value: v.id, label: v.label }))} />
            </div>
            {p ? (
              <TotalsList
                rows={[
                  { label: 'Price ex VAT', value: formatMoney(p.price) },
                  { label: 'Discount', value: `−${formatMoney(p.discount)}` },
                  { label: 'Net', value: formatMoney(p.net) },
                  { label: `VAT at ${p.rate}%`, value: formatMoney(p.vat) },
                  { label: 'Total inc VAT', value: formatMoney(p.total), emphasis: true },
                ]}
              />
            ) : (
              <p className="text-caption text-muted">Enter a price like 100.00.</p>
            )}
          </Panel>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <Panel
            title="Delivery zones"
            description="Charges ex VAT. Blank threshold: never free."
            flush
            actions={
              <Button variant="ghost" size="sm" icon={Plus} onClick={() => setAdding(true)}>
                Add zone
              </Button>
            }
          >
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[44rem] text-body">
                <caption className="sr-only">Delivery zones</caption>
                <thead className="text-left text-muted">
                  <tr className="border-b border-border">
                    <th scope="col" className="px-4 py-3 font-medium">Zone</th>
                    <th scope="col" className="px-4 py-3 font-medium">Charge (£)</th>
                    <th scope="col" className="px-4 py-3 font-medium">Free over (£)</th>
                    <th scope="col" className="px-4 py-3 font-medium">Lead time</th>
                    <th scope="col" className="px-4 py-3 font-medium">Active</th>
                    <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Remove</span></th>
                  </tr>
                </thead>
                <tbody>
                  {f.form.zones.map((z) => (
                    <tr key={z.id} className="border-b border-border last:border-0">
                      <th scope="row" className="px-4 py-2 text-left font-normal">
                        <TextField label="Zone name" hideLabel value={z.name} onChange={(e) => setZone(z.id, { name: e.target.value })} />
                      </th>
                      <td className="px-4 py-2">
                        <TextField label={`${z.name} charge`} hideLabel inputMode="decimal" value={z.charge} onChange={(e) => setZone(z.id, { charge: e.target.value })} />
                      </td>
                      <td className="px-4 py-2">
                        <TextField label={`${z.name} free delivery threshold`} hideLabel inputMode="decimal" value={z.freeOver ?? ''} onChange={(e) => setZone(z.id, { freeOver: e.target.value || null })} />
                      </td>
                      <td className="px-4 py-2">
                        <TextField label={`${z.name} lead time`} hideLabel value={z.days} onChange={(e) => setZone(z.id, { days: e.target.value })} />
                      </td>
                      <td className="px-4 py-2">
                        <Checkbox checked={z.active} onChange={(e) => setZone(z.id, { active: e.target.checked })} aria-label={`${z.name} active`} />
                      </td>
                      <td className="px-4 py-2">
                        <Button variant="ghost" size="sm" icon={Trash2} aria-label={`Remove ${z.name}`} onClick={() => f.set((cur) => ({ zones: cur.zones.filter((x) => x.id !== z.id) }))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Panel title="Collection and cut-off">
            <div className="grid gap-4 sm:grid-cols-2">
              <Checkbox checked={f.form.delivery.collectionEnabled} onChange={(e) => f.set((cur) => ({ delivery: { ...cur.delivery, collectionEnabled: e.target.checked } }))} label="Offer trade counter collection" />
              <TextField label="Next-day cut-off (UK time)" type="time" value={f.form.delivery.nextDayCutOff} onChange={(e) => f.set((cur) => ({ delivery: { ...cur.delivery, nextDayCutOff: e.target.value } }))} />
              <TextField label="Collection point" value={f.form.delivery.collectionPoint} onChange={(e) => f.set((cur) => ({ delivery: { ...cur.delivery, collectionPoint: e.target.value } }))} className="sm:col-span-2" />
            </div>
          </Panel>
        </div>
      )}
      <AddZoneDialog
        open={adding}
        onClose={() => setAdding(false)}
        onAdd={(zone) => f.set((cur) => ({ zones: [...cur.zones, { ...zone, id: `z-${cur.zones.length + 1}-${zone.name}` }] }))}
      />
    </>
  );
}

function AddZoneDialog({ open, onClose, onAdd }) {
  const [zone, setZone] = useState({ name: '', charge: '', freeOver: '', days: '', active: true });
  return (
    <ActionDialog
      open={open}
      onClose={onClose}
      title="Add delivery zone"
      description="UK postcodes only. Save the page to apply it."
      confirmLabel="Add zone"
      onConfirm={() => {
        if (!zone.name.trim()) throw new Error('Enter the zone name.');
        onAdd({ ...zone, freeOver: zone.freeOver || null });
        setZone({ name: '', charge: '', freeOver: '', days: '', active: true });
      }}
    >
      <TextField label="Zone name" value={zone.name} onChange={(e) => setZone((z) => ({ ...z, name: e.target.value }))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Charge ex VAT (£)" inputMode="decimal" value={zone.charge} onChange={(e) => setZone((z) => ({ ...z, charge: e.target.value }))} />
        <TextField label="Free over (£, optional)" inputMode="decimal" value={zone.freeOver} onChange={(e) => setZone((z) => ({ ...z, freeOver: e.target.value }))} />
      </div>
      <TextField label="Lead time" value={zone.days} onChange={(e) => setZone((z) => ({ ...z, days: e.target.value }))} placeholder="2–3 working days" />
    </ActionDialog>
  );
}

// --------------------------------------------------------------------------- notifications (152)

export function NotificationSettings() {
  const f = useSettingsForm(settingsService.notifications, (d) => settingsService.saveNotifications(d.events), 'Notification settings saved');
  const [testing, setTesting] = useState(false);
  const [email, setEmail] = useState('');
  useLayoutEffect(() => () => setTesting(false), []);
  const setEvent = (id, patch) => f.set((cur) => ({ events: cur.events.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
  const toggle = (e, key, label) =>
    e[key] === null ? (
      <span className="text-muted">Not sent</span>
    ) : (
      <Checkbox checked={e[key]} disabled={e.mandatory && key !== 'customerEmail'} onChange={(ev) => setEvent(e.id, { [key]: ev.target.checked })} aria-label={`${e.name}: ${label}`} />
    );
  return (
    <>
      <SettingsNav />
      <PageHeader
        back={{ href: '/settings', label: 'Back to settings' }}
        eyebrow="Settings"
        title="Notification settings"
        description="Which events send email or in-app alerts. Mandatory security alerts cannot be switched off; financial alerts go only to staff with the matching permission."
        actions={
          <>
            <Button variant="secondary" icon={BellRing} onClick={() => setTesting(true)}>
              Send a test
            </Button>
            <SaveButton busy={f.busy} onClick={f.submit}>
              Save notification settings
            </SaveButton>
          </>
        }
      />
      <KpiGrid
        label="Notification figures"
        data={f.form?.stats}
        className="mb-5"
        columns={6}
        cards={[
          { id: 'enabled', label: 'Events switched on', tone: 'accent', value: (d) => d.enabled },
          { id: 'templates', label: 'Customer emails', value: (d) => d.templates },
          { id: 'channels', label: 'Channels', value: () => 'Email, in-app' },
          { id: 'sent', label: 'Sent (30 days)', value: (d) => d.sent30d, caption: () => 'Sample figure' },
          { id: 'failed', label: 'Failed (30 days)', value: (d) => d.failed30d, captionTone: 'danger', caption: () => 'Sample figure' },
          { id: 'pending', label: 'Queued', tone: 'signature', value: (d) => d.pending },
        ]}
      />
      <FormError error={f.error} />
      {f.loading ? (
        <ListSkeleton rows={8} />
      ) : (
        <Panel title="Events" flush>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[44rem] text-body">
              <caption className="sr-only">Notification events</caption>
              <thead className="text-left text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="px-4 py-3 font-medium">Event</th>
                  <th scope="col" className="px-4 py-3 font-medium">Module</th>
                  <th scope="col" className="px-4 py-3 font-medium">Customer email</th>
                  <th scope="col" className="px-4 py-3 font-medium">Staff email</th>
                  <th scope="col" className="px-4 py-3 font-medium">In-app</th>
                </tr>
              </thead>
              <tbody>
                {f.form.events.map((e) => (
                  <tr key={e.id} className="border-b border-border last:border-0">
                    <th scope="row" className="px-4 py-2 text-left font-normal text-fg">
                      {e.name} {e.mandatory && <Badge tone="info">Mandatory</Badge>}
                    </th>
                    <td className="px-4 py-2 text-muted">{e.module}</td>
                    <td className="px-4 py-2">{toggle(e, 'customerEmail', 'customer email')}</td>
                    <td className="px-4 py-2">{toggle(e, 'adminEmail', 'staff email')}</td>
                    <td className="px-4 py-2">{toggle(e, 'inApp', 'in-app')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <ActionDialog
        open={testing}
        onClose={() => setTesting(false)}
        title="Send a test notification"
        confirmLabel="Send test"
        successMessage="Test notification sent"
        onConfirm={async () => {
          await settingsService.sendTest(email);
        }}
      >
        <TextField label="Send to" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </ActionDialog>
    </>
  );
}
