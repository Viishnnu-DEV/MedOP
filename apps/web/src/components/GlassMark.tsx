import { useId } from 'react';

/** Decorative optical-glass links. Vector surfaces stay sharp at every size. */
export function GlassMark() {
  const uid = useId().replace(/:/g, '');
  const ref = (name: string) => `url(#${uid}-${name})`;
  const link = (x: number, y: number, angle: number) => (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect x="-106" y="-61" width="212" height="122" rx="61" stroke={ref('edge')} strokeWidth="46" />
      <rect x="-106" y="-61" width="212" height="122" rx="61" stroke={ref('body')} strokeWidth="40" />
      <rect x="-106" y="-61" width="212" height="122" rx="61" stroke={ref('light')} strokeWidth="24" />
      <rect x="-123" y="-78" width="246" height="156" rx="78" stroke="white" strokeOpacity=".72" strokeWidth="2" />
      <rect x="-89" y="-44" width="178" height="88" rx="44" stroke="#d4ffff" strokeOpacity=".82" strokeWidth="3" />
    </g>
  );
  return <svg className="glass-art" viewBox="0 0 480 340" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`${uid}-edge`} x1="0" y1="0" x2=".85" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="#efffff"/><stop offset=".28" stopColor="#517abc"/><stop offset=".54" stopColor="#243e8d"/><stop offset=".76" stopColor="#c3fbff"/><stop offset="1" stopColor="#526dd2"/>
      </linearGradient>
      <linearGradient id={`${uid}-body`} x2=".74" y2="1">
        <stop stopColor="#ffffff"/><stop offset=".16" stopColor="#a8e6ff"/><stop offset=".37" stopColor="#769af4"/><stop offset=".55" stopColor="#4855c9"/><stop offset=".73" stopColor="#70caf9"/><stop offset=".9" stopColor="#dffcff"/><stop offset="1" stopColor="#b5a8ff"/>
      </linearGradient>
      <linearGradient id={`${uid}-light`} x2=".38" y2="1">
        <stop stopColor="white" stopOpacity=".95"/><stop offset=".27" stopColor="#b8f4ff" stopOpacity=".18"/><stop offset=".5" stopColor="#94a7ff" stopOpacity=".05"/><stop offset=".67" stopColor="#dfd7ff" stopOpacity=".65"/><stop offset="1" stopColor="white" stopOpacity=".25"/>
      </linearGradient>
      <clipPath id={`${uid}-cross`}><path d="M194 85h83v88h-83z"/></clipPath>
    </defs>
    {link(291,140,-39)}
    {link(189,202,-39)}
    <g clipPath={ref('cross')}>{link(291,140,-39)}</g>
  </svg>;
}
