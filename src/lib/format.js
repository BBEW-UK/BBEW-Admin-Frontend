/**
 * Display formatting only. Money arrives from the API as decimal strings (Prisma
 * Decimal); it is converted to a number here purely to format it. Never do financial
 * arithmetic in the frontend: totals come from the backend.
 */

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
const gbpCompact = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const integer = new Intl.NumberFormat('en-GB');
const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Europe/London',
});
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/London',
});

/** Money from a decimal string. A missing amount (null, undefined, '') shows as "—", never £0.00. */
export function formatMoney(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? gbp.format(n) : '—';
}

export function formatMoneyCompact(value) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? gbpCompact.format(n) : '—';
}

export function formatInteger(value) {
  const n = Number(value);
  return Number.isFinite(n) ? integer.format(Math.round(n)) : '—';
}

/**
 * `part` as a share of `whole`, e.g. "82.4%" (one decimal, trailing ".0" dropped). For
 * counts only: money is never divided in the UI.
 */
export function formatPercent(part, whole) {
  if (!whole) return '0%';
  const value = Math.round((Number(part) / Number(whole)) * 1000) / 10;
  return `${Number.isFinite(value) ? value : 0}%`;
}

export function formatDate(iso) {
  return iso ? dateFmt.format(new Date(iso)) : '—';
}

export function formatDateTime(iso) {
  return iso ? dateTimeFmt.format(new Date(iso)) : '—';
}

/** "SNAKE_CASE_ENUM" → "Snake case enum" */
export function humanize(value) {
  if (!value) return '';
  const text = String(value).toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function initials(firstName = '', lastName = '') {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || '?';
}

/** Wall-clock date and time in Europe/London (from date and time inputs) as an ISO instant. */
export function londonToIso(date, time = '00:00') {
  if (!date) return null;
  const guess = new Date(`${date}T${time || '00:00'}:00Z`);
  if (Number.isNaN(guess.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(guess);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const [h, m] = (time || '00:00').split(':').map(Number);
  let offset = get('hour') * 60 + get('minute') - (h * 60 + m);
  if (offset > 720) offset -= 1440;
  if (offset < -720) offset += 1440;
  return new Date(guess.getTime() - offset * 60000).toISOString();
}

/** An ISO instant as Europe/London `{ date: 'YYYY-MM-DD', time: 'HH:MM' }` for date and time inputs. */
export function isoToLondon(iso) {
  if (!iso) return { date: '', time: '' };
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const get = (type) => parts.find((p) => p.type === type).value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}
