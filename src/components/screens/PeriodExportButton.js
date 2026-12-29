'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/Field';
import { errorMessage } from '@/lib/api/errors';
import { saveBlob } from '@/lib/download';
import { londonToIso } from '@/lib/format';

/** The day after a `YYYY-MM-DD` date: the API's `to` is exclusive, the dialog's is not. */
function nextDay(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * "Export" button + period dialog for CSV files the API makes itself (invoices, credit
 * notes, orders). Unlike ExportButton it has no row limit and the server chooses the
 * columns. Dates are UK days, both included; blank means no limit.
 *
 * @param {{ noun: string, fileName: string,
 *   download: (period: { from?: string, to?: string }) => Promise<Blob> }} props
 */
export function PeriodExportButton({ noun, fileName, download }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const backwards = Boolean(from && to && from > to);

  async function run() {
    setBusy(true);
    try {
      const period = { from: from ? londonToIso(from) : undefined, to: to ? londonToIso(nextDay(to)) : undefined };
      saveBlob(await download(period), fileName);
      toast({ title: `${noun.charAt(0).toUpperCase()}${noun.slice(1)} exported`, tone: 'success' });
      setOpen(false);
    } catch (error) {
      toast({ title: 'Export failed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="secondary" icon={Download} onClick={() => setOpen(true)}>
        Export
      </Button>
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={`Export ${noun}`}
        description="A CSV file with one row per record, oldest first. Leave a date blank for no limit."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button icon={Download} onClick={run} loading={busy} disabled={backwards}>
              Export CSV
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 pb-2 sm:grid-cols-2">
          <TextField label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <TextField label="To (included)" type="date" value={to} onChange={(e) => setTo(e.target.value)} error={backwards ? 'Choose a date after the start.' : undefined} />
        </div>
      </Dialog>
    </>
  );
}
