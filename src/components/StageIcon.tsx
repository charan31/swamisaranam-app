import { Image } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { StageIconName } from '../lib/swamy-stage';

const AYYAPPA = require('../../assets/images/ayyappa-chinmudra.png');

/**
 * The icon for a Swamy title. The 18 steps use icon-font glyphs. A Guru Swamy past the 18th gets the seated Lord
 * Ayyappa in Chinmudra, the locket senior Guruswamys wear (drawn in assets/images/ayyappa-chinmudra.svg), tinted
 * to the given colour. It is drawn a little larger than a glyph because it has more detail.
 */
export function StageIcon({ name, size, color }: { name: StageIconName; size: number; color: string }) {
  if (name === 'ayyappa') {
    const s = Math.round(size * 1.2);
    return <Image source={AYYAPPA} style={{ width: s, height: s, tintColor: color }} accessibilityIgnoresInvertColors />;
  }
  return <MaterialCommunityIcons name={name} size={size} color={color} />;
}
