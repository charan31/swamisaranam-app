// Days are plain YYYY-MM-DD strings, the same as the server.
const pad = (n: number) => String(n).padStart(2, '0');
export const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const todayLocal = () => toDay(new Date());
export const daysUntil = (day: string) => Math.round((fromDay(day).getTime() - fromDay(todayLocal()).getTime()) / 864e5);
export const prettyDay = (s?: string | null) => (s ? fromDay(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
