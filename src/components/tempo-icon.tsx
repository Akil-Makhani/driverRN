/**
 * A small goods tempo seen from the side (open load bed, cab on the right),
 * drawn in SVG in the app's blues so it stays sharp at any size. Replaces the
 * 25 px truck.png that blurred when stretched on the dashboard cards.
 */
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export function TempoIcon({ width = 36 }: { width?: number }) {
  // viewBox is 30 x 15
  return (
    <Svg width={width} height={(width * 15) / 30} viewBox="1 4 30 15">
      {/* load bed */}
      <Rect x={1.5} y={5} width={17} height={9.5} rx={1} fill="#4D8193" />
      <Rect x={1.5} y={5} width={17} height={1.6} rx={0.6} fill="#336F83" />
      <Path d="M5.7 6.6v7.9M10 6.6v7.9M14.3 6.6v7.9" stroke="#80A5B2" strokeWidth={0.7} />
      {/* cab */}
      <Path
        d="M19 14.5V6.5c0-.8.6-1.5 1.5-1.5h5.2c.6 0 1.1.3 1.4.8l2.6 4.4c.2.3.3.7.3 1.1v3.2z"
        fill="#004B64"
      />
      <Path d="M21 6.6h4.4l2.3 3.9H21z" fill="#CCE7F0" />
      <Rect x={19} y={13.2} width={11} height={1.3} fill="#003647" />
      <Rect x={29} y={11.3} width={1.2} height={1.1} rx={0.3} fill="#FBBC04" />
      {/* chassis and wheels */}
      <Rect x={1.5} y={14.2} width={28.7} height={1.4} rx={0.5} fill="#1F2A30" />
      <Circle cx={6.5} cy={16} r={2.6} fill="#1F2A30" />
      <Circle cx={6.5} cy={16} r={1.1} fill="#B3C9D1" />
      <Circle cx={24.5} cy={16} r={2.6} fill="#1F2A30" />
      <Circle cx={24.5} cy={16} r={1.1} fill="#B3C9D1" />
    </Svg>
  );
}
