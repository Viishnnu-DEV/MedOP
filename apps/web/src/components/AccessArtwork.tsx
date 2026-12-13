import { useId } from 'react';

export function AccessArtwork({ register }: { register: boolean }) {
  const id = useId().replace(/:/g, '');
  const fill = (part: string) => `url(#${id}-${part})`;
  return (
    <svg className="access-illustration" viewBox="0 0 320 220" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-glass`} x2=".85" y2="1">
          <stop stopColor={register ? '#c4ffef' : '#d7faff'}/>
          <stop offset=".37" stopColor={register ? '#6ce1d1' : '#89bfff'}/>
          <stop offset=".69" stopColor={register ? '#188e9e' : '#6278db'}/>
          <stop offset="1" stopColor={register ? '#4abda9' : '#b5a9fb'}/>
        </linearGradient>
        <linearGradient id={`${id}-rim`} x2=".4" y2="1">
          <stop stopColor="white"/><stop offset=".45" stopColor="#a7edff"/><stop offset="1" stopColor="#606ea9"/>
        </linearGradient>
      </defs>
      {register ? <g transform="rotate(-9 160 110)">
        <rect x="59" y="46" width="210" height="136" rx="17" fill="#24666e" stroke="#8af0df" opacity=".65" transform="rotate(15 160 110)"/>
        <rect x="50" y="48" width="218" height="140" rx="17" fill="#155066"/>
        <rect x="49" y="42" width="218" height="140" rx="17" fill={fill('glass')} stroke={fill('rim')} strokeWidth="3"/>
        <path d="M65 66h46" stroke="#164d60" strokeWidth="4" strokeLinecap="round"/>
        <rect x="66" y="83" width="61" height="69" rx="12" fill="#efffff" opacity=".7"/>
        <circle cx="96" cy="105" r="10" fill="#307488"/>
        <path d="M77 140a19 19 0 0 1 38 0" fill="#307488"/>
        <path d="M144 98h78m-78 16h52m-52 16h64" stroke="#17536d" strokeWidth="5" strokeLinecap="round" opacity=".75"/>
        <circle cx="252" cy="166" r="24" fill="#124859" stroke="#aaffeb" strokeWidth="2"/>
        <path d="M252 156v20m-10-10h20" stroke="#c2fff0" strokeWidth="4" strokeLinecap="round"/>
      </g> : <g transform="rotate(-10 160 110)">
        <path d="M125 105V72a36 36 0 0 1 72 0v33" fill="none" stroke="#405ca7" strokeWidth="19"/>
        <path d="M122 103V69a36 36 0 0 1 72 0v34" fill="none" stroke={fill('rim')} strokeWidth="15"/>
        <path d="M117 84V69a41 41 0 0 1 44-41" fill="none" stroke="white" strokeWidth="2" opacity=".85"/>
        <rect x="99" y="89" width="128" height="101" rx="21" fill="#454d9a"/>
        <rect x="94" y="83" width="128" height="101" rx="21" fill={fill('glass')} stroke={fill('rim')} strokeWidth="3"/>
        <path d="M105 113v-9a11 11 0 0 1 11-11h56" fill="none" stroke="white" strokeWidth="2" opacity=".75"/>
        <path d="M152 138a10 10 0 1 1 12 0l4 16h-20z" fill="#283a76" stroke="#c6deff" strokeWidth="1.5"/>
      </g>}
    </svg>
  );
}
