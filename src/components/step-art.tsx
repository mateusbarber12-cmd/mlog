/** Desenhos próprios das três etapas do cadastro. */
const navy = "#0c2a46", orange = "#f47a20", tint = "#dfeaf5", peach = "#ffe6d3";

export function StepArt({ kind }: { kind: "form" | "review" | "road" }) {
  return (
    <svg viewBox="0 0 320 220" aria-hidden className="h-auto w-full">
      <ellipse cx="160" cy="198" rx="118" ry="9" fill="#e9edf1" />
      {kind === "form" && <>
        <rect x="108" y="18" width="104" height="180" rx="18" fill={navy} /><rect x="116" y="30" width="88" height="156" rx="10" fill="#fff" />
        <circle cx="160" cy="58" r="14" fill={peach} /><circle cx="160" cy="54" r="5" fill={orange} /><path d="M151 66a9 7 0 0 1 18 0z" fill={orange} />
        {[84, 104, 124].map((y) => <rect key={y} x="126" y={y} width="68" height="12" rx="4" fill={tint} />)}
        <rect x="126" y="150" width="68" height="18" rx="7" fill={orange} />
        <g transform="rotate(38 226 116)"><rect x="218" y="62" width="17" height="78" rx="3" fill={orange} /><path d="M218 140h17l-8.5 18z" fill={peach} /><path d="M223.500 151h6l-3 7z" fill={navy} /><rect x="218" y="54" width="17" height="13" rx="4" fill={navy} /></g>
      </>}
      {kind === "review" && <>
        <g transform="rotate(-7 150 110)"><rect x="92" y="26" width="122" height="160" rx="12" fill={navy} /><rect x="101" y="38" width="104" height="138" rx="6" fill="#fff" /><rect x="132" y="18" width="42" height="20" rx="7" fill={orange} />
          <rect x="112" y="54" width="34" height="38" rx="5" fill={tint} /><circle cx="129" cy="68" r="7" fill={navy} /><path d="M117 88a12 10 0 0 1 24 0z" fill={navy} />
          {[58, 72, 84].map((y, i) => <rect key={y} x="154" y={y} width={i === 2 ? 26 : 40} height="6" rx="3" fill={tint} />)}
          {[108, 128, 148].map((y) => <g key={y}><rect x="112" y={y} width="12" height="12" rx="3.500" fill={peach} /><path d={`m115 ${y + 6} 2.500 2.500 4.500-5`} fill="none" stroke="#a84300" strokeWidth="2" strokeLinecap="round" /><rect x="132" y={y + 3} width="62" height="6" rx="3" fill={tint} /></g>)}</g>
        <circle cx="226" cy="150" r="33" fill="#fff" /><circle cx="226" cy="150" r="28" fill={orange} /><path d="m213 151 9 9 18-20" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {kind === "road" && <>
        <rect x="46" y="70" width="142" height="100" rx="10" fill={navy} /><path d="M196 98h40c6 0 10 2 13 7l19 31c2 3 3 6 3 10v24h-75z" fill={orange} /><path d="M208 110h25c3 0 5 1 7 4l13 22h-45z" fill="#fff" />
        <g transform="translate(117 118) scale(.52) translate(-50 -52)" fill="none" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round"><path d="M14 92V46L50 76" stroke="#fff" /><path d="M86 92V46L50 76" stroke={orange} /><circle cx="14" cy="17" r="12" fill="#fff" stroke="none" /><circle cx="86" cy="17" r="12" fill={orange} stroke="none" /></g>
        <rect x="42" y="166" width="230" height="9" rx="4.500" fill="#53626f" />{[88, 228].map((x) => <g key={x}><circle cx={x} cy="176" r="21" fill="#24282c" /><circle cx={x} cy="176" r="9" fill="#cfd8e0" /></g>)}
        <path d="M242 24c-14 0-24 10-24 23 0 16 24 34 24 34s24-18 24-34c0-13-10-23-24-23z" fill={orange} /><circle cx="242" cy="47" r="9" fill="#fff" />
      </>}
    </svg>
  );
}
