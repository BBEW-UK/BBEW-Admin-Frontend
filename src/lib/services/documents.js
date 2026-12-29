/**
 * Mapping shared by invoices and credit notes (BBEW-Backend docs/api/invoices.md). Both
 * are snapshots: every figure is shown as the API gives it.
 */

/** Who issued the document, as stored on it. */
export function sellerOf(s) {
  return { name: s.name, address: s.addressLines.join(', '), vat: s.vatNumber, companyNo: s.companyNumber, email: s.email };
}

/** Address block lines for a document. */
export function addressLines(a, accountName) {
  if (!a) return [accountName];
  return [a.companyName ?? accountName, a.contactName, a.line1, a.line2, [a.townCity, a.postcode].filter(Boolean).join(' ')].filter((line, i, all) => line && all.indexOf(line) === i);
}

/** "VAT at 20%" rows, one per rate. */
export const vatRows = (breakdown) => breakdown.map((v) => ({ percent: v.vatPercent, net: v.net, vat: v.vat }));
