import Ionicons from '@expo/vector-icons/Ionicons';
import type { Locale } from '../i18n';
import type { Notif } from './guru';
import { C } from './theme';

export type Icon = React.ComponentProps<typeof Ionicons>['name'];

/** How each kind of notification looks: its icon, its label and its sentence in the reader's language. */
export function notifLook(n: Notif, t: Locale): { icon: Icon; tone: string; label: string; body: string } {
  switch (n.type) {
    case 'EVENT_POSTED':
      return { icon: 'calendar', tone: C.saffron, label: t.kEvent, body: n.text };
    case 'JOIN_ACCEPTED':
      return { icon: 'checkmark-circle', tone: C.ok, label: t.kGuru, body: t.notifAccepted(n.text) };
    case 'JOIN_DECLINED':
      return { icon: 'close-circle', tone: C.err, label: t.kGuru, body: t.notifDeclined(n.text) };
    case 'JOIN_REQUEST':
      return { icon: 'person-add', tone: C.gold, label: t.kReq, body: n.text };
    case 'POOJA_DONE':
      return { icon: 'flame', tone: C.saffron, label: t.kPooja, body: n.text };
    case 'NIYAMAM_DONE':
      return { icon: 'list', tone: C.gold, label: t.kNia, body: n.text };
    default:
      return { icon: 'sparkles', tone: C.gold, label: t.kDeek, body: n.text };
  }
}
