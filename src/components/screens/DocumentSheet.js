import { TotalsList } from '@/components/ui/Panel';
import { IS_MOCK } from '@/lib/config';
import { formatInteger, formatMoney } from '@/lib/format';

import { ProductCell } from './ProductCell';

/** Document header. Matches Settings → Business information (sample values until the settings API exists). */
export const COMPANY = {
  name: 'BBEW Electrical Wholesale Ltd',
  address: 'Unit 14, Meridian Business Park, Birmingham, B46 1HT, United Kingdom',
  vat: 'GB 842 9104 22',
  companyNo: '09412840',
  email: 'accounts@bbew.co.uk',
};

/**
 * A printable document preview: VAT invoice, quotation, credit note, receipt (designs
 * 156, 158, 169, 171). Values arrive formatted or as decimal strings; nothing is
 * calculated here.
 *
 * @param {{
 *   kind: string, number: string,
 *   meta: Array<{ label: string, value: React.ReactNode }>,
 *   party: { heading: string, lines: Array<string | null | undefined> },
 *   lines?: Array<{ key: string, name: string, sku?: string, imageUrl?: string | null, quantity: number, unitPriceExVat?: string, lineTotalExVat?: string }>,
 *   totals?: Array<{ label: string, value: string, emphasis?: boolean }>,
 *   note?: React.ReactNode, children?: React.ReactNode,
 *   seller?: { name: string, address: string, vat: string, companyNo?: string | null },
 *     // who issued it, as stored on the document; default: the sample company details
 * }} props
 */
export function DocumentSheet({ kind, number, meta, party, lines, totals, note, children, seller }) {
  // The sample company details must never appear on a live document.
  const from = seller ?? (IS_MOCK ? COMPANY : { name: 'BBEW' });
  return (
    <article aria-label={`${kind} ${number}`} className="mx-auto w-full max-w-3xl rounded-lg border border-border bg-surface p-5 font-document text-fg shadow-card sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-h4">{from.name}</p>
          {from.address && <p className="text-caption text-muted">{from.address}</p>}
          <p className="text-caption text-muted">
            {from.vat && `VAT reg ${from.vat}`}
            {from.companyNo && ` · Company no. ${from.companyNo}`}
          </p>
        </div>
        <div className="text-right">
          <p className="text-meta tracking-wide text-muted uppercase">{kind}</p>
          <p className="font-mono text-h4">{number}</p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 border-b border-border py-5 sm:grid-cols-2">
        <div>
          <p className="text-meta tracking-wide text-muted uppercase">{party.heading}</p>
          {party.lines.filter(Boolean).map((line, i) => (
            <p key={i} className={i === 0 ? 'font-semibold' : 'text-caption text-muted'}>
              {line}
            </p>
          ))}
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-body sm:text-right">
          {meta.map((m) => (
            <div key={m.label} className="contents">
              <dt className="text-muted">{m.label}</dt>
              <dd>{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {lines && (
        <div className="relative overflow-x-auto py-4">
          <table className="w-full min-w-[32rem] text-body">
            <caption className="sr-only">Lines</caption>
            <thead>
              <tr className="border-b border-border text-left text-meta text-muted">
                <th scope="col" className="py-2 pr-3 font-semibold">Item</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">Qty</th>
                {lines[0]?.unitPriceExVat !== undefined && <th scope="col" className="py-2 pr-3 text-right font-semibold">Unit ex VAT</th>}
                {lines[0]?.lineTotalExVat !== undefined && <th scope="col" className="py-2 text-right font-semibold">Total ex VAT</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lines.map((l) => (
                <tr key={l.key}>
                  <td className="py-2 pr-3">
                    {l.imageUrl ? (
                      <ProductCell name={l.name} sku={l.sku} src={l.imageUrl} />
                    ) : (
                      <>
                        {l.name}
                        {l.sku && <span className="block font-mono text-meta text-muted">{l.sku}</span>}
                      </>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatInteger(l.quantity)}</td>
                  {l.unitPriceExVat !== undefined && <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(l.unitPriceExVat)}</td>}
                  {l.lineTotalExVat !== undefined && <td className="py-2 text-right tabular-nums">{formatMoney(l.lineTotalExVat)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totals && (
        <div className="ml-auto w-full max-w-xs border-t border-border pt-3">
          <TotalsList rows={totals} />
        </div>
      )}

      {children}

      {note && <footer className="mt-6 border-t border-border pt-4 text-meta text-muted">{note}</footer>}
    </article>
  );
}
