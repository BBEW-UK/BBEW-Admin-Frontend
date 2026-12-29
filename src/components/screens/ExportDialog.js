'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';

import { useToast } from '@/components/feedback/ToastProvider';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Dialog } from '@/components/ui/Dialog';
import { errorMessage } from '@/lib/api/errors';
import { saveCsv } from '@/lib/download';

/**
 * "Export" button + CSV configuration dialog (the designs' export popups): choose which
 * column groups to include, then download. `load()` returns the rows to export.
 *
 * @param {{ noun: string, fileName: string, load: () => Promise<any[]>,
 *   groups: Array<{ id: string, label: string, columns: Array<{ label: string, value: (row: any) => unknown }>, required?: boolean }>,
 *   label?: string, size?: 'sm' | 'md', variant?: 'secondary' | 'ghost' }} props
 */
export function ExportButton({ noun, fileName, load, groups, label = 'Export', size = 'md', variant = 'secondary' }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(() => new Set(groups.map((g) => g.id)));
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const rows = await load();
      const columns = groups.filter((g) => g.required || chosen.has(g.id)).flatMap((g) => g.columns);
      saveCsv(fileName, rows, columns);
      toast({ title: `${rows.length} ${noun} exported`, tone: 'success' });
      setOpen(false);
    } catch (error) {
      toast({ title: 'Export failed', description: errorMessage(error), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant={variant} size={size} icon={Download} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={`Export ${noun}`}
        description="A CSV file with one row per record. Money is in pounds, VAT shown separately."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button icon={Download} onClick={run} loading={busy}>
              Export CSV
            </Button>
          </>
        }
      >
        <fieldset className="flex flex-col pb-2">
          <legend className="mb-1 text-body font-semibold text-fg">Columns to include</legend>
          {groups.map((g) => (
            <Checkbox
              key={g.id}
              label={g.label}
              description={g.columns.map((c) => c.label).join(', ')}
              checked={g.required || chosen.has(g.id)}
              disabled={g.required}
              onChange={() =>
                setChosen((set) => {
                  const next = new Set(set);
                  if (next.has(g.id)) next.delete(g.id);
                  else next.add(g.id);
                  return next;
                })
              }
            />
          ))}
        </fieldset>
      </Dialog>
    </>
  );
}
