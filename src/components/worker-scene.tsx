/** Profissional com uniforme MLOG. Para usar uma foto real, troque só este componente. */
export function WorkerScene() {
  return (
    <svg viewBox="0 0 640 620" className="block h-auto w-full" role="img" aria-label="Profissional com capacete e uniforme laranja da MLOG segurando uma caixa">
      <defs>
        <clipPath id="ws"><path d="M0 130Q0 96 34 92L606 40Q640 38 640 72V620H0Z" /></clipPath>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#dfe3e4" /><stop offset="1" stopColor="#b9c0c3" /></linearGradient>
        <linearGradient id="shirt" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#f98a35" /><stop offset=".6" stopColor="#f47a20" /><stop offset="1" stopColor="#d9640f" /></linearGradient>
        <linearGradient id="hat" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#fff" /><stop offset="1" stopColor="#d5d9db" /></linearGradient>
      </defs>
      <g clipPath="url(#ws)">
        <path d="M0 0h640v620H0z" fill="url(#wall)" /><path d="M190 96h270v120H190z" fill="#f7f9f9" /><path d="M280 96v120M370 96v120" stroke="#cdd3d5" strokeWidth="5" />
        <path d="M0 520h640v100H0z" fill="#8f979b" />
        {[0, 500].map((x) => (
          <g key={x} transform={`translate(${x})`}>
            <path d="M8 60v500M132 60v500" stroke="#3a4b57" strokeWidth="12" />
            {[190, 320, 450].map((y) => <path key={y} d={`M0 ${y}h140`} stroke="#c9560b" strokeWidth="12" />)}
            <g fill="#c69a6b"><path d="M20 126h50v58H20zM76 142h44v42H76zM18 262h62v52H18zM86 246h36v68H86zM22 392h44v52H22zM72 380h50v64H72z" /></g>
            <g fill="#a87e52"><path d="M56 126h14v58H56zM108 142h12v42h-12zM66 262h14v52H66zM112 246h10v68h-10zM56 392h10v52H56zM110 380h12v64h-12z" /></g>
          </g>
        ))}
      </g>
      {/* corpo */}
      <path d="M282 300h76v70h-76z" fill="#8a5233" /><path d="M282 318q38 34 76 6v28h-76z" fill="#6f3f26" />
      <path d="M120 620q4-150 34-206 16-30 58-42l70-22q38 34 76 0l70 22q42 12 58 42 30 56 34 206z" fill="url(#shirt)" />
      <path d="M276 350q44 50 88 0l10 4q-54 66-108 0z" fill="#b94f08" />
      <path d="M196 470q8 60 4 150M444 470q-8 60-4 150" stroke="#c25a0e" strokeWidth="5" fill="none" />
      <path d="M126 540q38 12 74 8v20q-40 4-76-8zM514 540q-38 12-74 8v20q40 4 76-8z" fill="#f3f4f2" /><path d="M124 562q38 12 76 8v8q-40 4-77-8zM516 562q-38 12-76 8v8q40 4 77-8z" fill="#c8d63a" />
      <g transform="translate(252 414)">
        <path d="M8 34V8l15 14L38 8v26" fill="none" stroke="#fff" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" />
        <g fill="#f47a20" stroke="#fff" strokeWidth="3"><circle cx="8" cy="35" r="5.5" /><circle cx="38" cy="35" r="5.5" /></g>
        <text x="53" y="36" fontSize="36" fontWeight="700" fill="#fff" style={{ fontFamily: "var(--font-display)" }}>MLOG</text>
      </g>
      {/* rosto */}
      <path d="M232 212q-14-4-14 18 2 30 20 34zM408 212q14-4 14 18-2 30-20 34z" fill="#8a5233" />
      <path d="M232 168h176v66q0 52-34 82-26 22-54 22t-54-22q-34-30-34-82z" fill="#a5663f" />
      <path d="M352 168h56v66q0 52-34 82-24 20-50 22 40-50 28-170z" fill="#955a36" />
      <path d="M232 176h12q0 30-6 52l-6 4zM408 176h-12q0 30 6 52l6 4z" fill="#2a1c15" />
      <path d="M258 212q16-10 34-3M348 209q18-7 34 3" stroke="#2a1c15" strokeWidth="6" strokeLinecap="round" fill="none" />
      <g fill="#fff"><ellipse cx="277" cy="230" rx="13" ry="8" /><ellipse cx="363" cy="230" rx="13" ry="8" /></g><g fill="#2a1c15"><circle cx="278" cy="230" r="7" /><circle cx="362" cy="230" r="7" /></g>
      <path d="M264 226q13-9 27 0M349 226q13-9 27 0" stroke="#2a1c15" strokeWidth="3" fill="none" />
      <path d="M322 232q4 24 9 32-10 8-22 1" stroke="#75442a" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d="M288 286q32 20 64 0-10 24-32 24t-32-24z" fill="#fff" /><path d="M284 284q36 20 72 0" stroke="#6b3524" strokeWidth="5" strokeLinecap="round" fill="none" />
      {/* capacete */}
      <path d="M224 172q-2-104 96-108 98 4 96 108z" fill="url(#hat)" /><path d="M304 64q16-6 32 0l6 104h-44z" fill="#eef0f1" /><path d="M298 168l6-104M342 168l-6-104" stroke="#c3c9cc" strokeWidth="3" />
      <path d="M206 170q114-34 228 0 8 14-6 18-108-26-216 0-14-4-6-18z" fill="#fff" /><path d="M212 188q108-26 216 0-4 5-12 6-96-20-192 0-8-1-12-6z" fill="#b8bfc2" />
      {/* caixa e mãos */}
      <path d="M184 506h272v114H184z" fill="#d3a472" /><path d="M184 506l22-18h228l22 18z" fill="#e6be90" /><path d="M296 506h48v52h-48z" fill="#efd3ae" /><path d="M300 488h40l4 18h-48z" fill="#f5dfc1" /><path d="M412 506h44v114h-44z" fill="#bd8d5c" />
      <path d="M158 566q0-22 22-22h22q14 0 14 11t-12 11q14 2 13 13t-14 10q10 3 9 12t-14 10h-40zM482 566q0-22-22-22h-22q-14 0-14 11t12 11q-14 2-13 13t14 10q-10 3-9 12t14 10h40z" fill="#a5663f" />
    </svg>
  );
}
