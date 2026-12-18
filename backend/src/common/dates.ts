/** Today in India (IST) as YYYY-MM-DD. The app's audience is in India. */
export function todayIST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));

/** DATE column value for a YYYY-MM-DD string. */
export const toDate = (s: string): Date => new Date(s + 'T00:00:00.000Z');

export const fromDate = (d: Date | null | undefined): string | null => (d ? d.toISOString().slice(0, 10) : null);

export const addDays = (s: string, n: number): string => fromDate(new Date(toDate(s).getTime() + n * 864e5))!;

export const daysBetween = (a: string, b: string): number => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 864e5);
