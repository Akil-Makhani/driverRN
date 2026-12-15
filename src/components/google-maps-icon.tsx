/**
 * The multicolour map pin of Google Maps, drawn in SVG, for buttons that open
 * directions in Google Maps (dashboard trip card), so the driver sees at a
 * glance where the tap takes them.
 */
import Svg, { Circle, ClipPath, Defs, G, Path, Polygon } from 'react-native-svg';

const PIN =
  'M12 1C7.58 1 4 4.58 4 9c0 2.1.8 3.9 2.1 5.5C8.2 17 10.6 19.3 11.3 22.4c.1.4.4.6.7.6s.6-.2.7-.6c.7-3.1 3.1-5.4 5.2-7.9C19.2 12.9 20 11.1 20 9c0-4.42-3.58-8-8-8z';

export function GoogleMapsIcon({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <ClipPath id="gmPin">
          <Path d={PIN} />
        </ClipPath>
      </Defs>
      <G clipPath="url(#gmPin)">
        {/* Green: left side */}
        <Polygon points="0,0 12,9 0,24" fill="#34A853" />
        {/* Blue: upper left */}
        <Polygon points="0,0 15,0 12,9 4,13" fill="#1A73E8" />
        {/* Red: upper right */}
        <Polygon points="15,0 24,0 24,8 12,9" fill="#EA4335" />
        {/* Yellow: lower right and the tip */}
        <Polygon points="24,8 24,24 0,24 12,9" fill="#FBBC04" />
      </G>
      <Circle cx={12} cy={9} r={3.1} fill="#FFFFFF" />
    </Svg>
  );
}
