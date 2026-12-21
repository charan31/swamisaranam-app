import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Locale } from '../i18n';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
/** An icon-font glyph, or 'ayyappa': the seated Lord Ayyappa in Chinmudra, drawn as an image (see StageIcon). */
export type StageIconName = Icon | 'ayyappa';

/**
 * The 18 Swamy titles, one for each of the 18 sacred steps of Sabarimala. A Swami's Nth Deeksha gives the title for
 * year N. After the 18th, the title stays Guru Swamy for every Deeksha that follows; the count keeps going up. Its
 * sign is the seated Lord Ayyappa in Chinmudra, the locket senior Guruswamys wear, which points to Tattvamasi
 * ("You are That") rather than a year. The names and symbols are in the
 * language files (t.titles, t.titleSymbols); the icons below stand for the symbols. The icon set has no trident
 * or conch, so a pitchfork and a bugle stand in for them.
 */
const ICONS: Icon[] = [
  'arrow-projectile', // 1 Kanni: arrow
  'sword', // 2 Kathi: sword
  'bell', // 3 Ganta: bell
  'mace', // 4 Gada: mace
  'bow-arrow', // 5 Peru / Guru: bow
  'fire', // 6 Jyoti: sacred flame
  'white-balance-sunny', // 7 Surya: sun
  'moon-waning-crescent', // 8 Chandra: moon
  'pitchfork', // 9 Trishula: trident
  'dharmachakra', // 10 Vishnu Chakra: Sudarshana chakra
  'bugle', // 11 Shankadhara: conch
  'snake', // 12 Nagabharana: serpent ornament
  'yin-yang', // 13 Srihari: Vishnu and Shiva as one
  'spa', // 14 Padma: lotus
  'star-four-points', // 15 Sri: auspiciousness
  'image-filter-hdr', // 16 Sri Sabari / Rathigiri: the hill abode
  'om', // 17 Omkaara: Om
  'palm-tree', // 18 Narikela: coconut, the Kalpavriksha
];

/**
 * A Deeksha number's title, symbol and icon, in the reader's language. `year` is the number shown on the medallion:
 * the step, 1 to 18, or the Deeksha count itself after that.
 */
export function swamyStage(n: number, t: Locale): { year: number; title: string; symbol: string; icon: StageIconName } {
  const y = Math.max(1, n);
  if (y > 18) return { year: y, title: t.guruSwamyTitle, symbol: t.guruSwamySymbol, icon: 'ayyappa' };
  return { year: y, title: t.titles[y - 1], symbol: t.titleSymbols[y - 1], icon: ICONS[y - 1] };
}
