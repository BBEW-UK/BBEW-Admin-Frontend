'use client';

import { Pencil, Plus, Store, Trash2 } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionDialog } from '@/components/screens/ActionDialog';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextArea, TextField } from '@/components/ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { Switch } from '@/components/ui/Switch';
import { errorMessage } from '@/lib/api/errors';
import { useResource } from '@/lib/hooks/useResource';
import { settingsService } from '@/lib/services/settings';

import { SettingsNav } from './StoreSettings';

const EMPTY = { name: '', addressLine1: '', townCity: '', postcode: '', phone: '', hours: '', instructions: '', active: true };

/** Settings → Collection stores: where customers collect Click & Collect orders. */
export function CollectionStoresView() {
  const { toast } = useToast();
  const list = useResource(() => settingsService.collectionStores(), []);
  const [editing, setEditing] = useState(null); // a store, or EMPTY for a new one
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(null);
  useLayoutEffect(
    () => () => {
      setEditing(null);
      setRemoving(null);
    },
    [],
  );

  async function setActive(store, active) {
    setBusy(store.id);
    try {
      await settingsService.setCollectionStoreActive(store.id, active);
      list.setData((all) => all.map((s) => (s.id === store.id ? { ...s, active } : s)));
      toast({ title: active ? `${store.name} is open for collection` : `${store.name} is closed for new collections`, tone: 'success' });
    } catch (error) {
      toast({ title: 'Store not changed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <SettingsNav />
      <PageHeader
        back={{ href: '/settings', label: 'Back to settings' }}
        eyebrow="Settings"
        title="Collection stores"
        description="Stores customers can choose at checkout for Click & Collect."
        actions={
          <Button icon={Plus} onClick={() => setEditing(EMPTY)}>
            Add store
          </Button>
        }
      />
      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <ListSkeleton rows={3} />
      ) : list.data.length === 0 ? (
        <EmptyState icon={Store} title="No collection stores" description="Add a store so customers can choose Click & Collect." />
      ) : (
        <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {list.data.map((store) => (
            <li key={store.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-card sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 text-section text-fg">{store.name}</h2>
                <Badge tone={store.active ? 'success' : 'neutral'}>{store.active ? 'Open' : 'Closed'}</Badge>
              </div>
              <div className="flex-1 text-body text-muted">
                <p>
                  {store.addressLine1}, {store.townCity} {store.postcode}
                </p>
                <p>{store.hours}</p>
                {store.phone && <p>{store.phone}</p>}
                {store.instructions && <p className="mt-2">{store.instructions}</p>}
              </div>
              <Switch
                label="Offer at checkout"
                description={`${store.waiting} ${store.waiting === 1 ? 'order' : 'orders'} waiting to be collected`}
                checked={store.active}
                disabled={busy === store.id}
                onChange={(active) => setActive(store, active)}
              />
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(store)}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setRemoving(store)}>
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <StoreDialog key={editing.id ?? 'new'} store={editing} onClose={() => setEditing(null)} onSaved={list.reload} />}
      <ActionDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.name ?? 'store'}?`}
        description="Customers can no longer choose it. Past orders keep the store's name and address."
        confirmLabel="Remove store"
        tone="danger"
        successMessage="Store removed"
        onConfirm={async () => {
          await settingsService.removeCollectionStore(removing.id);
          list.reload();
        }}
      />
    </>
  );
}

function StoreDialog({ store, onClose, onSaved }) {
  const [form, setForm] = useState(store);
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) });
  return (
    <ActionDialog
      open
      onClose={onClose}
      size="lg"
      title={store.id ? `Edit ${store.name}` : 'Add collection store'}
      confirmLabel="Save store"
      successMessage="Store saved"
      onConfirm={async () => {
        await settingsService.saveCollectionStore(form);
        onSaved();
      }}
    >
      <TextField label="Store name" {...field('name')} data-autofocus />
      <TextField label="Address" {...field('addressLine1')} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label="Town or city" {...field('townCity')} />
        <TextField label="Postcode" {...field('postcode')} />
        <TextField label="Phone (optional)" type="tel" {...field('phone')} />
        <TextField label="Opening hours" {...field('hours')} placeholder="Mon to Fri 7:00–17:00" />
      </div>
      <TextArea label="Collection instructions (optional)" rows={2} {...field('instructions')} />
    </ActionDialog>
  );
}
