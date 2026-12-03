/**
 * Last day to register, from Brazilian date text. Sources show a single date ("14/12/2026"),
 * an extension ("Prorrogado até23/11/2026") or a period ("20/11 a21/12/2026",
 * "09 a14/01/2027"); in every case the last full date is the deadline. Impossible dates are
 * rejected, not rolled over.
 */
export function parseDeadline(text: string): Date | null {
  const dates = text.match(/\d{2}\/\d{2}\/\d{4}/g);
  const last = dates?.[dates.length - 1];
  if (!last) return null;

  const [day, month, year] = last.split('/').map(Number) as [
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return isReal ? date : null;
}
