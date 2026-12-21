// Sabarimala temple opening dates for the 2026–27 season. The Travancore Devaswom Board announces them each year
// and they can shift by a day: check sabarimalaonline.org and update this list every season.
// Days are YYYY-MM-DD; a one-day entry has the same start and end. The names are in each language file in src/i18n.

export type CalKind = 'monthly' | 'mandala' | 'makaravilakku' | 'vishu' | 'special';
export type Crowd = 'quiet' | 'moderate' | 'high' | 'extreme';
export type CalEntry = {
  start: string;
  end: string;
  kind: CalKind;
  crowd: Crowd;
  /** Keys into each language's cal.names and cal.notes (src/i18n). */
  name: CalName;
  note?: CalNote;
};

import type { Locale } from '../i18n/en';

type CalName = keyof Locale['cal']['names'];
type CalNote = keyof Locale['cal']['notes'];

export const CAL_SEASON = '2027–28';

export const SABARIMALA_CALENDAR: CalEntry[] = [
  { start: '2026-11-16', end: '2026-11-16', kind: 'mandala', crowd: 'extreme', name: 'mandalaOpens', note: 'mandalaStart' },
  { start: '2026-11-17', end: '2026-12-27', kind: 'mandala', crowd: 'extreme', name: 'mandalaSeason' },
  { start: '2026-11-17', end: '2026-11-17', kind: 'mandala', crowd: 'extreme', name: 'mandalaBegins' },
  { start: '2026-11-21', end: '2026-11-21', kind: 'special', crowd: 'high', name: 'utpannaEkadasi' },
  { start: '2026-11-24', end: '2026-11-24', kind: 'special', crowd: 'extreme', name: 'karthikaPournami' },
  { start: '2026-12-06', end: '2026-12-06', kind: 'special', crowd: 'high', name: 'mokshadaEkadasi' },
  { start: '2026-12-20', end: '2026-12-20', kind: 'special', crowd: 'high', name: 'saphalaEkadasi' },
  { start: '2026-12-26', end: '2026-12-26', kind: 'mandala', crowd: 'extreme', name: 'mandalaPoojaDay' },
  { start: '2026-12-27', end: '2026-12-27', kind: 'mandala', crowd: 'extreme', name: 'mandalaCloses' },
  { start: '2026-12-30', end: '2027-01-20', kind: 'makaravilakku', crowd: 'extreme', name: 'makaravilakkuSeason' },
  { start: '2026-12-30', end: '2026-12-30', kind: 'makaravilakku', crowd: 'extreme', name: 'makaravilakkuOpens' },
  { start: '2027-01-13', end: '2027-01-13', kind: 'makaravilakku', crowd: 'extreme', name: 'thiruvabharanam' },
  { start: '2027-01-14', end: '2027-01-14', kind: 'makaravilakku', crowd: 'extreme', name: 'makarajyothi', note: 'jyothiTime' },
  { start: '2027-01-20', end: '2027-01-20', kind: 'makaravilakku', crowd: 'extreme', name: 'makaravilakkuCloses' },
  { start: '2027-01-21', end: '2027-01-25', kind: 'monthly', crowd: 'quiet', name: 'makaram' },
  { start: '2027-02-12', end: '2027-02-17', kind: 'monthly', crowd: 'quiet', name: 'kumbham' },
  { start: '2027-03-14', end: '2027-03-19', kind: 'monthly', crowd: 'quiet', name: 'meenam' },
  { start: '2027-04-10', end: '2027-04-19', kind: 'vishu', crowd: 'moderate', name: 'vishuSeason' },
  { start: '2027-04-10', end: '2027-04-10', kind: 'vishu', crowd: 'moderate', name: 'vishuOpens' },
  { start: '2027-04-14', end: '2027-04-18', kind: 'monthly', crowd: 'quiet', name: 'medam', note: 'inVishu' },
  { start: '2027-04-14', end: '2027-04-14', kind: 'vishu', crowd: 'moderate', name: 'vishukkani' },
  { start: '2027-04-19', end: '2027-04-19', kind: 'vishu', crowd: 'moderate', name: 'vishuCloses' },
  { start: '2027-05-14', end: '2027-05-19', kind: 'monthly', crowd: 'quiet', name: 'edavam' },
  { start: '2027-06-12', end: '2027-06-13', kind: 'special', crowd: 'quiet', name: 'idolInstallation' },
  { start: '2027-06-15', end: '2027-06-20', kind: 'monthly', crowd: 'quiet', name: 'mithunam' },
  { start: '2027-07-16', end: '2027-07-21', kind: 'monthly', crowd: 'quiet', name: 'karkidakam' },
  { start: '2027-08-17', end: '2027-08-22', kind: 'monthly', crowd: 'quiet', name: 'chingam', note: 'onam' },
  { start: '2027-09-10', end: '2027-09-14', kind: 'special', crowd: 'quiet', name: 'onamPooja' },
  { start: '2027-09-17', end: '2027-09-22', kind: 'monthly', crowd: 'quiet', name: 'kanni' },
  { start: '2027-10-17', end: '2027-10-22', kind: 'monthly', crowd: 'quiet', name: 'thulam', note: 'lastMonthly' },
  { start: '2027-10-28', end: '2027-10-29', kind: 'special', crowd: 'quiet', name: 'chithiraAttathirunal' },
  { start: '2027-11-16', end: '2027-11-16', kind: 'mandala', crowd: 'extreme', name: 'mandalaOpens', note: 'mandalaStart' },
  { start: '2027-11-17', end: '2027-11-17', kind: 'mandala', crowd: 'extreme', name: 'mandalaBegins' },
  { start: '2027-11-17', end: '2027-12-27', kind: 'mandala', crowd: 'extreme', name: 'mandalaSeason' },
  { start: '2027-12-27', end: '2027-12-27', kind: 'mandala', crowd: 'extreme', name: 'mandalaPoojaDay' },
  { start: '2027-12-27', end: '2027-12-27', kind: 'mandala', crowd: 'extreme', name: 'mandalaCloses' },
  { start: '2027-12-30', end: '2028-01-20', kind: 'makaravilakku', crowd: 'extreme', name: 'makaravilakkuSeason' },
  { start: '2027-12-30', end: '2027-12-30', kind: 'makaravilakku', crowd: 'extreme', name: 'makaravilakkuOpens' },
  { start: '2028-01-14', end: '2028-01-14', kind: 'makaravilakku', crowd: 'extreme', name: 'thiruvabharanam' },
  { start: '2028-01-15', end: '2028-01-15', kind: 'makaravilakku', crowd: 'extreme', name: 'makarajyothi', note: 'jyothiTime' },

];

/**
 * The next dates from today, for Home: one entry per start day, so a season and its opening day are not both
 * listed (the one-day entry is kept).
 */
export function upcomingDates(today: string, n: number): CalEntry[] {
  const out: CalEntry[] = [];
  for (const e of SABARIMALA_CALENDAR.filter((x) => x.start >= today).sort((a, b) => a.start.localeCompare(b.start))) {
    const same = out.findIndex((x) => x.start === e.start);
    if (same < 0) out.push(e);
    else if (out[same].start !== out[same].end && e.start === e.end) out[same] = e;
    if (out.length > n) break;
  }
  return out.slice(0, n);
}

/** The opening that includes today, if any. The longest wins, so the season ("Mandala season") names the day. */
export const openToday = (today: string): CalEntry | undefined =>
  SABARIMALA_CALENDAR.filter((e) => e.start <= today && e.end >= today).sort((a, b) => b.end.localeCompare(a.end) || a.start.localeCompare(b.start))[0];

/**
 * While the temple is closed: the day it next opens. Special days fall inside an opening, so the next entry of any
 * other kind is the next opening.
 */
export const nextOpening = (today: string): string | undefined =>
  SABARIMALA_CALENDAR.filter((e) => e.start > today && e.kind !== 'special').map((e) => e.start).sort()[0];
