// Isometric faces share the same projection, so the window grids follow each roof.
export function Hospital() {
  return (
    <svg viewBox="0 -25 620 525" aria-hidden="true" className="campus">
      <defs>
        {[
          ['ceramic', '#ffffff', '#c6e8ef'],
          ['shade', '#bde1ee', '#689fc5'],
          ['glass', '#67dedc', '#176ba3'],
          ['sea', '#20d4ba', '#007e8a'],
          ['leaf', '#77e2b3', '#009991'],
          ['base', '#d9f8f5', '#a4d9de'],
        ].map(([id, a, b]) => (
          <linearGradient id={id} key={id} x2=".6" y2="1">
            <stop stopColor={a} />
            <stop offset="1" stopColor={b} />
          </linearGradient>
        ))}
        <g id="tree">
          <ellipse rx="21" ry="8" fill="#287e95" opacity=".19" />
          <path
            d="M0 0v-33"
            stroke="#25718a"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M0-11C-34-11-15-72 0-72S34-11 0-11" fill="url(#leaf)" />
          <path
            d="M0-11Q15-36 0-72C16-72 34-11 0-11"
            fill="#007f86"
            opacity=".29"
          />
        </g>
        <g id="plus">
          <path d="M-7-21H7V-7H21V7H7V21H-7V7H-21V-7H-7Z" />
        </g>
      </defs>
      <path
        d="M77 336C-5 185 187 14 369 25S657 239 548 361 154 483 77 336"
        fill="#47d4c2"
        opacity=".12"
      />
      <g fill="#30cbb5">
        <use href="#plus" transform="translate(98 181) scale(.65)" />
        <use href="#plus" transform="translate(521 147) scale(.42)" />
        <use
          href="#plus"
          transform="translate(182 76) scale(.4)"
          opacity=".55"
        />
      </g>
      <path
        d="M53 339l279-126 261 106v19q0 10-14 16L355 467q-23 12-46 2L69 365q-16-7-16-16Z"
        fill="url(#shade)"
      />
      <path
        d="M65 322l231-112q18-9 42-1l243 99q25 11 0 24L353 445q-21 10-43 1L65 344q-24-11 0-22"
        fill="url(#base)"
        stroke="#efffff"
        strokeWidth="4"
      />
      <path d="M266 425l250-125 48 20-250 125" fill="#82b5cb" />
      <path
        d="M290 435l250-125"
        stroke="white"
        strokeWidth="3"
        strokeDasharray="13 10"
      />
      <use href="#tree" x="123" y="303" />
      <use href="#tree" x="531" y="289" />
      {[
        [227, 166, 106, 80, 149],
        [372, 121, 152, 115, 237],
      ].map(([x = 0, y = 0, w = 0, d = 0, h = 0], index) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <g transform="matrix(1 .42 0 1 0 0)">
            <rect x={-d} width={d} height={h} fill="url(#shade)" />
            <rect x={-d} y="8" width={d} height="8" fill="#6aa2bc" />
            {Array.from({ length: Math.floor((h - 12) / 32) }, (_, i) => (
              <g key={i} transform={`translate(${-d + 10} ${26 + i * 31})`}>
                <rect width={d - 20} height="19" rx="2" fill="#276b95" />
                <rect y="3" width={d - 20} height="16" fill="url(#glass)" />
                {[0.25, 0.5, 0.75].map((n) => (
                  <path
                    key={n}
                    d={`M${(d - 20) * n} 0v19`}
                    stroke="#aed8e8"
                    strokeWidth="4"
                  />
                ))}
              </g>
            ))}
          </g>
          <g transform="matrix(1 -.5 0 1 0 0)">
            <rect width={w} height={h} fill="url(#ceramic)" />
            <rect y="8" width={w} height="8" fill="#acdbdf" />
            {index === 1 && (
              <use href="#plus" x={w / 2} y="47" fill="url(#sea)" />
            )}
            {Array.from(
              { length: index === 1 ? 3 : index === 0 ? 4 : 2 },
              (_, i) => (
                <g
                  key={i}
                  transform={`translate(12 ${(index === 1 ? 79 : 25) + 31 * i})`}
                >
                  <rect width={w - 24} height="21" rx="2" fill="#abccd8" />
                  <rect width={w - 24} height="18" rx="2" fill="url(#glass)" />
                  {[0.2, 0.4, 0.6, 0.8].map((n) => (
                    <path
                      key={n}
                      d={`M${(w - 24) * n} 0v20`}
                      stroke="#ecffff"
                      strokeWidth="4"
                    />
                  ))}
                </g>
              ),
            )}
            {index === 1 && (
              <>
                <rect
                  x="34"
                  y="187"
                  width="84"
                  height="50"
                  fill="url(#glass)"
                />
                <path
                  d="M76 187v50m-22 0v-50m44 0v50"
                  stroke="#e2f7fc"
                  strokeWidth="3"
                />
              </>
            )}
          </g>
          <path
            d={`M0 0l${-d} ${-0.42 * d} ${w} ${-0.5 * w} ${d} ${0.42 * d}Z`}
            fill="white"
            stroke="#f6ffff"
            strokeWidth="4"
          />
          <path
            d={`M0 -8l${15 - d} ${-0.42 * (d - 15)} ${w - 16} ${-0.5 * (w - 16)} ${d - 15} ${0.42 * (d - 15)}Z`}
            fill="url(#base)"
          />
        </g>
      ))}
      <path d="M391 287l104-52 30 13-104 52Z" fill="#50e3ce" />
      <path d="M421 300l104-52v12l-104 52Z" fill="url(#sea)" />
      <path d="M421 300l-30-13v12l30 13Z" fill="#047b8a" />
      <path d="M419 310v48m98-97v48" stroke="#568ba7" strokeWidth="5" />
      <use href="#tree" x="263" y="366" />
      <use href="#tree" transform="translate(294 383) scale(.74)" />
      <use href="#tree" transform="translate(539 310) scale(.68)" />
      <use href="#tree" x="406" y="398" />
      <use href="#tree" transform="translate(375 409) scale(.65)" />
    </svg>
  );
}
