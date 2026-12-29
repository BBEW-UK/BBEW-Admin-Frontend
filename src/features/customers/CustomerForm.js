'use client';

import { UserPlus } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ExportButton } from '@/components/screens/ExportDialog';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextArea, TextField } from '@/components/ui/Field';
import { Tabs } from '@/components/ui/Tabs';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { formatDateTime } from '@/lib/format';
import { useResource } from '@/lib/hooks/useResource';
import { customersService } from '@/lib/services/customers';
import { pricingService } from '@/lib/services/pricing';

const TYPES = [
  { value: 'RETAIL', label: 'Regular customer' },
  { value: 'TRADE', label: 'Trade account' },
];

const EMPTY = {
  accountType: 'RETAIL',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  address: { line1: '', line2: '', townCity: '', postcode: '' },
  deliverySame: true,
  company: { legalName: '', companyNumber: '', vatNumber: '' },
  priceListId: '',
  internalNotes: '',
};

function fromAccount(account) {
  const owner = account.members.find((m) => m.role === 'OWNER') ?? account.members[0];
  return {
    ...EMPTY,
    accountType: account.accountType,
    firstName: owner?.firstName ?? '',
    lastName: owner?.lastName ?? '',
    email: owner?.email ?? '',
    phone: account.addresses[0]?.phone ?? '',
    company: { legalName: account.company?.legalName ?? '', companyNumber: account.company?.companyNumber ?? '', vatNumber: account.company?.vatNumber ?? '' },
    internalNotes: account.internalNotes ?? '',
  };
}

function Section({ title, children }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-3 font-sans text-body font-semibold text-fg">{title}</legend>
      {children}
    </fieldset>
  );
}

/**
 * Add or edit a customer account (designs 28 and 38). Mounted only while open, so the
 * form starts fresh each time. Email stays read-only on edit: it is the sign-in.
 */
export function CustomerFormDialog({ account, accountType, onClose, onSaved }) {
  const { toast } = useToast();
  const editing = Boolean(account);
  const [form, setForm] = useState(() => (account ? fromAccount(account) : { ...EMPTY, accountType: accountType ?? 'RETAIL' }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const lists = useResource(() => (editing ? Promise.resolve([]) : pricingService.priceLists()), [editing]);
  const trade = form.accountType === 'TRADE';
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setIn = (key, patch) => setForm((f) => ({ ...f, [key]: { ...f[key], ...patch } }));

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const saved = editing ? await customersService.update(account.id, form) : await customersService.create(form);
      if (!editing && form.priceListId) await pricingService.setAccountList(saved.id, form.priceListId);
      toast({ title: editing ? 'Changes saved' : `${saved.name} created`, tone: 'success' });
      onSaved(saved);
    } catch (error) {
      const fields = fieldErrors(error);
      setErrors(fields);
      if (!Object.keys(fields).length) toast({ title: editing ? 'Changes not saved' : 'Account not created', description: errorMessage(error), tone: 'danger' });
    } finally {
      setSaving(false);
    }
  }

  const title = editing ? `Edit ${account.name}` : trade ? 'Add trade account' : 'Add customer';
  const description = editing
    ? `${account.accountType === 'TRADE' ? 'Trade account' : 'Regular customer'} · updated ${formatDateTime(account.updatedAt)}${account.updatedBy ? ` by ${account.updatedBy}` : ''}`
    : trade
      ? 'A UK Trade account, approved on creation. The owner gets an email to set a password.'
      : 'A Regular customer account. The customer gets an email to set a password.';

  return (
    <Dialog
      open
      onClose={() => !saving && onClose()}
      size="drawer"
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="customer-form" icon={editing ? undefined : UserPlus} loading={saving}>
            {editing ? 'Save changes' : trade ? 'Create trade account' : 'Create customer'}
          </Button>
        </>
      }
    >
      <form id="customer-form" noValidate onSubmit={submit} className="flex flex-col gap-6">
        {!editing && !accountType && <Tabs tabs={TYPES} value={form.accountType} onChange={(value) => set({ accountType: value })} ariaLabel="Account type" fullWidth />}

        {trade && (
          <Section title="Business">
            <TextField label="Registered company name" value={form.company.legalName} onChange={(e) => setIn('company', { legalName: e.target.value })} error={errors.legalName} autoComplete="organization" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label="Company number" value={form.company.companyNumber} onChange={(e) => setIn('company', { companyNumber: e.target.value })} error={errors.companyNumber} hint="Companies House, 8 characters" />
              <TextField label="UK VAT number" value={form.company.vatNumber} onChange={(e) => setIn('company', { vatNumber: e.target.value })} error={errors.vatNumber} placeholder="GB 123 4567 89" />
            </div>
          </Section>
        )}

        <Section title={trade ? 'Primary contact' : 'Customer'}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField label="First name" value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} error={errors.firstName} autoComplete="given-name" placeholder="e.g. Emily" />
            <TextField label="Last name" value={form.lastName} onChange={(e) => set({ lastName: e.target.value })} error={errors.lastName} autoComplete="family-name" placeholder="e.g. Carter" />
          </div>
          {editing ? (
            <TextField label={trade ? 'Work email' : 'Email address'} value={form.email} readOnly hint="The sign-in email. The customer changes it from their account." />
          ) : (
            <TextField label={trade ? 'Work email' : 'Email address'} type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} error={errors.email} autoComplete="email" placeholder="emily.carter@example.co.uk" />
          )}
          <TextField label="Phone number" type="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" placeholder="07700 900123" />
        </Section>

        {!editing && (
          <Section title={trade ? 'Registered business address' : 'Billing address'}>
            <TextField label="Address line 1" value={form.address.line1} onChange={(e) => setIn('address', { line1: e.target.value })} error={errors.line1} autoComplete="address-line1" />
            <TextField label="Address line 2 (optional)" value={form.address.line2} onChange={(e) => setIn('address', { line2: e.target.value })} autoComplete="address-line2" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <TextField label="Town or city" value={form.address.townCity} onChange={(e) => setIn('address', { townCity: e.target.value })} error={errors.townCity} autoComplete="address-level2" />
              <TextField label="Postcode" value={form.address.postcode} onChange={(e) => setIn('address', { postcode: e.target.value })} error={errors.postcode} autoComplete="postal-code" placeholder="e.g. SW1A 1AA" />
            </div>
            <Checkbox checked={form.deliverySame} onChange={(e) => set({ deliverySame: e.target.checked })} label={trade ? 'Also the default delivery address' : 'Delivery address is the same as billing'} />
          </Section>
        )}

        {trade && !editing && (
          <Section title="Trade pricing">
            <SelectField
              label="Price list"
              value={form.priceListId}
              onChange={(e) => set({ priceListId: e.target.value })}
              hint="Without one, the account gets the Trade list. Agreed prices are added under Customer pricing."
              options={[{ value: '', label: 'Standard Trade list' }, ...(lists.data ?? []).filter((l) => l.kind === 'CUSTOM' && l.isActive).map((l) => ({ value: l.id, label: l.name }))]}
            />
          </Section>
        )}

        <TextArea label="Internal notes" rows={3} value={form.internalNotes} onChange={(e) => set({ internalNotes: e.target.value })} hint="Only staff see these." />
      </form>
    </Dialog>
  );
}

const EXPORT_GROUPS = [
  { id: 'account', label: 'Account and statuses', required: true, columns: [{ label: 'Account', value: (a) => a.name }, { label: 'Type', value: (a) => a.accountType }, { label: 'Account status', value: (a) => a.accountStatus }, { label: 'Trade application', value: (a) => a.tradeApplicationStatus }, { label: 'Credit', value: (a) => a.creditStatus }] },
  { id: 'contact', label: 'Owner and phone', columns: [{ label: 'Owner', value: (a) => a.ownerName }, { label: 'Email', value: (a) => a.ownerEmail }, { label: 'Phone', value: (a) => a.phone }] },
  { id: 'company', label: 'Company and VAT number', columns: [{ label: 'Registered name', value: (a) => a.legalName }, { label: 'Company number', value: (a) => a.companyNumber }, { label: 'VAT number', value: (a) => a.vatNumber }] },
  { id: 'address', label: 'Town and postcode', columns: [{ label: 'Town or city', value: (a) => a.townCity }, { label: 'Postcode', value: (a) => a.postcode }] },
  { id: 'meta', label: 'Members and created date', columns: [{ label: 'Members', value: (a) => a.members }, { label: 'Created', value: (a) => a.createdAt }] },
];

/** CSV export of the accounts matching the current filters (designs 28 and 38). */
export function CustomerExportButton({ query }) {
  return <ExportButton noun="accounts" fileName="bbew-customers.csv" load={() => customersService.exportRows(query)} groups={EXPORT_GROUPS} />;
}
