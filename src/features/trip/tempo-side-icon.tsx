/**
 * A small tempo seen from the side, facing right: the vehicle on the trip
 * status tracker, between the step it has passed and the next one.
 */
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

export function TempoSideIcon({
  width = 34,
  color,
}: {
  width?: number;
  /** The body colour; the wheels, window and lamp keep their own. */
  color: string;
}) {
  return (
    <Svg width={width} height={(width * 26) / 40} viewBox="0 0 40 26">
      {/* Load body */}
      <Rect x={1} y={5} width={23} height={13} rx={1.5} fill={color} />
      <Line x1={7} y1={6.5} x2={7} y2={16.5} stroke="#FFFFFF" strokeOpacity={0.25} strokeWidth={1} />
      <Line x1={12.5} y1={6.5} x2={12.5} y2={16.5} stroke="#FFFFFF" strokeOpacity={0.25} strokeWidth={1} />
      <Line x1={18} y1={6.5} x2={18} y2={16.5} stroke="#FFFFFF" strokeOpacity={0.25} strokeWidth={1} />
      {/* Cab and its window */}
      <Path
        d="M25 6 L31.5 6 Q33 6 33.8 7.3 L37.6 13 Q38.5 14.3 38.5 15.8 L38.5 18 Q38.5 19 37.5 19 L25 19 Z"
        fill={color}
      />
      <Path d="M27 8 L31 8 Q31.8 8 32.3 8.7 L35 12.6 L27 12.6 Z" fill="#BFE3F2" />
      {/* Chassis, wheels, headlamp */}
      <Rect x={0.5} y={17.5} width={38} height={2.6} rx={1.2} fill={color} opacity={0.85} />
      <Circle cx={8} cy={20.5} r={3.8} fill="#222222" />
      <Circle cx={8} cy={20.5} r={1.6} fill="#C9D3D8" />
      <Circle cx={31} cy={20.5} r={3.8} fill="#222222" />
      <Circle cx={31} cy={20.5} r={1.6} fill="#C9D3D8" />
      <Rect x={36.6} y={14.2} width={2} height={1.6} rx={0.6} fill="#FFD54F" />
    </Svg>
  );
}
