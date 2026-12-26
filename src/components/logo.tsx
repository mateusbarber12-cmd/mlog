/** Logo provisória. Para usar a oficial, troque só este arquivo e src/app/icon.svg. */
export function Logo({ dark = false, className = "h-10" }: { dark?: boolean; className?: string }) {
  const text = dark ? "#fff" : "#24282c";
  const hole = dark ? "#24282c" : "#fff";
  return (
    <svg viewBox="0 0 256 76" className={`w-auto ${className}`} role="img" aria-label="MLOG – Soluções que Conectam">
      <path d="M14 62V16l28 26 28-26v46" fill="none" stroke="#f47a20" strokeWidth="12" strokeLinejoin="round" strokeLinecap="round" />
      <g fill={hole} stroke="#f47a20" strokeWidth="5"><circle cx="14" cy="62" r="9" /><circle cx="70" cy="62" r="9" /></g>
      <g fill={text} style={{ fontFamily: "var(--font-barlow-semi)" }}>
        <text x="94" y="49" fontSize="48" fontWeight="700">MLOG</text>
        <text x="95" y="69" fontSize="15.5" fontWeight="600">Soluções que Conectam</text>
      </g>
    </svg>
  );
}
