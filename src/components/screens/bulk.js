/**
 * Tells the user how a bulk action went: what changed, and why anything was left out.
 * Services answer bulk actions with `{ updated, failed: [{ id, message }] }`.
 *
 * @param {(toast: object) => void} toast from useToast()
 * @param {{ updated: string[], failed: Array<{ id: string, message: string }> }} result
 * @param {{ one: string, many: string, done: string }} words e.g. account, accounts, suspended
 */
export function toastBulkResult(toast, { updated, failed }, { one, many, done }) {
  const count = (n) => `${n} ${n === 1 ? one : many}`;
  const reasons = [...new Set(failed.map((f) => f.message))].join(' ');
  if (!updated.length) toast({ title: `No ${many} ${done}`, description: reasons || undefined, tone: 'danger' });
  else if (failed.length) toast({ title: `${count(updated.length)} ${done}, ${failed.length} not`, description: reasons, tone: 'warning' });
  else toast({ title: `${count(updated.length)} ${done}`, tone: 'success' });
}
