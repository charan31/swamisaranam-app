import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Locale } from '../i18n';
import type { Event, EventCategory, EventMeal } from './dates';

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** The event categories in the order the form shows them, with their icons. Names are in t.evCategories. */
export const EVENT_CATEGORIES: { id: EventCategory; icon: Icon }[] = [
  { id: 'PADI_POOJA', icon: 'stairs' },
  { id: 'BHAJAN', icon: 'music' },
  { id: 'SPECIAL_POOJA', icon: 'candle' },
];
export const EVENT_MEALS: EventMeal[] = ['BIKSHA', 'ALPAHARAM'];

export const categoryName = (c: EventCategory, t: Locale) => t.evCategories[EVENT_CATEGORIES.findIndex((x) => x.id === c)] ?? '';
export const categoryIcon = (c: EventCategory): Icon => EVENT_CATEGORIES.find((x) => x.id === c)?.icon ?? 'calendar';
export const mealName = (m: EventMeal, t: Locale) => t.evMeals[EVENT_MEALS.indexOf(m)] ?? '';

/** Places left on an event with a limit; null when it is open to everyone. */
export const placesLeft = (e: Pick<Event, 'capacity' | 'interested'>) => (e.capacity == null ? null : Math.max(0, e.capacity - e.interested));
