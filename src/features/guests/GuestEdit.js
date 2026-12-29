'use client';

import { useRouter } from 'next/navigation';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { ExportButton } from '@/components/screens/ExportDialog';
import { RecordHeader, RecordLoader } from '@/components/screens/RecordScreen';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { Panel } from '@/components/ui/Panel';
import { errorMessage } from '@/lib/api/errors';
import { formatDateTime } from '@/lib/format';
import { guestsService } from '@/lib/services/guests';

import { guestExportGroups } from './GuestsView';

const FIELDS = [
  { key: 'firstName', label: 'First name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'email', label: 'Email address', type: 'email' },
  { key: 'phone', label: 'Phone number', type: 'tel' },
  { key: 'line1', label: 'Address line' },
  { key: 'city', label: 'Town or city' },
  { key: 'postcode', label: 'Postcode' },
];

/** Edit guest information, change review and export, design 62. */
export function GuestEdit() {
  return (
    <RecordLoader get={guestsService.get} backHref="/guests" backLabel="Back to guests" noun="Guest">
      {(guest) => <GuestForm key={guest.id} guest={guest} />}
    </RecordLoader>
  );
}

function GuestForm({ guest: g }) {
  const router = useRouter();
  const { toast } = useToast();
  const initial = { firstName: g.firstName, lastName: g.lastName, email: g.email, phone: g.phone, line1: g.address.line1, city: g.address.city, postcode: g.address.postcode };
  const [form, setForm] = useState(initial);
  const [reason, setReason] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useLayoutEffect(() => () => setReviewing(false), []);

  const changes = FIELDS.filter((f) => form[f.key] !== initial[f.key]);
  const invalid = !form.firstName.trim() || !form.lastName.trim() || !/^\S+@\S+\.\S+$/.test(form.email);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await guestsService.update(g.id, { firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim(), phone: form.phone.trim(), address: { line1: form.line1, city: form.city, postcode: form.postcode }, reason });
      toast({ title: 'Guest information updated', description: 'Past orders and issued invoices keep their original details.', tone: 'success' });
      router.push(`/guests/view?id=${g.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  return (
    <>
      <RecordHeader
        backHref={`/guests/view?id=${g.id}`}
        backLabel="Back to guest"
        eyebrow="Guest data governance"
        title="Edit guest information"
        meta={<p className="text-caption text-muted">Update permitted contact information without changing historical orders or issued invoices.</p>}
        actions={<ExportButton noun="guests" fileName="bbew-guests.csv" load={() => guestsService.list()} groups={guestExportGroups} label="Export guests" />}
      />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <Panel title={`${g.name} · ${g.code}`} actions={<Badge tone="neutral">Unregistered</Badge>} className="lg:col-span-2">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <TextField key={f.key} label={f.label} type={f.type} value={form[f.key]} onChange={(e) => setForm((v) => ({ ...v, [f.key]: e.target.value }))} className={f.key === 'line1' ? 'sm:col-span-2' : undefined} />
            ))}
            <TextField label="Reason for update" className="sm:col-span-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Guest asked us to correct their email address" />
          </div>
          {g.updatedBy && <p className="mt-4 text-meta text-subtle">Last updated by {g.updatedBy} on {formatDateTime(g.updatedAt)}</p>}
          {error && (
            <p role="alert" className="mt-4 text-body text-danger">
              {error}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" href={`/guests/view?id=${g.id}`}>
              Cancel
            </Button>
            <Button variant="secondary" disabled={changes.length === 0} onClick={() => setReviewing(true)}>
              Review changes
            </Button>
            <Button loading={saving} disabled={changes.length === 0 || invalid || !reason.trim()} onClick={save}>
              Save changes
            </Button>
          </div>
        </Panel>
        <Panel title="Change review" description="Historical orders preserved">
          {!reviewing || changes.length === 0 ? (
            <p className="text-caption text-muted">{changes.length ? `${changes.length} field${changes.length === 1 ? '' : 's'} changed. Select Review changes to compare.` : 'No changes yet.'}</p>
          ) : (
            <dl className="flex flex-col gap-3 text-body">
              {changes.map((f) => (
                <div key={f.key}>
                  <dt className="text-meta text-muted">{f.label}</dt>
                  <dd className="text-subtle line-through">{initial[f.key] || '—'}</dd>
                  <dd className="text-fg">{form[f.key] || '—'}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-4 text-meta text-muted">Applies to the guest contact record and future reference. Completed orders and issued invoices are unchanged.</p>
        </Panel>
      </div>
    </>
  );
}
