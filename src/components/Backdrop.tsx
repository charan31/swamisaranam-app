import { Image, type ImageSourcePropType } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/**
 * A picture fixed behind the top of a screen whose bottom fades into the page. The fade covers the picture from
 * fadeFrom (0–1 of its height) down; colors and locations describe it from there.
 */
export function Backdrop({ source, height, fadeFrom, colors, locations, label }: {
  source: ImageSourcePropType;
  height: number;
  fadeFrom: number;
  colors: readonly [string, string, ...string[]];
  locations: readonly [number, number, ...number[]];
  label?: string;
}) {
  return (
    <>
      <Image
        source={source}
        resizeMode="cover"
        accessibilityLabel={label}
        accessibilityIgnoresInvertColors
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height }}
      />
      <LinearGradient
        pointerEvents="none"
        colors={colors}
        locations={locations}
        style={{ position: 'absolute', top: height * fadeFrom, left: 0, right: 0, height: height * (1 - fadeFrom) + 2 }}
      />
    </>
  );
}
