import { formatDate, humanize } from '@/lib/format';

/** Trade application states worth a second badge; approved and never applied say nothing new. */
export function tradeStatusLabel({ tradeApplicationStatus: status }) {
  if (status === 'NOT_APPLIED' || status === 'APPROVED') return null;
  return status === 'MORE_INFORMATION_REQUIRED' ? 'Trade: info needed' : `Trade: ${humanize(status).toLowerCase()}`;
}

/** The line under an account's name: its number, or what the API has instead. */
export function accountReference({ code, company, createdAt }) {
  return code ?? (company?.companyNumber ? `Co. ${company.companyNumber}` : `Since ${formatDate(createdAt)}`);
}
