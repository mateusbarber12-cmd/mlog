/** Blocos usados nas páginas públicas. */
export function Steps({ items }: { items: [string, string][] }) {
  return (
    <ol className="mt-10 grid gap-8 md:grid-cols-4 md:gap-0">
      {items.map(([title, text], i) => (
        <li key={title} className="relative pl-12 md:pl-0 md:pr-6 md:pt-12">
          <span aria-hidden className={`absolute bg-ink ${i === items.length - 1 ? "hidden" : ""} left-[14px] top-4 h-[calc(100%+2rem)] w-1 md:left-4 md:top-[14px] md:h-1 md:w-full`} />
          <span aria-hidden className="absolute left-0 top-0 size-8 rounded-full border-[6px] border-ink bg-white" />
          <h3 className="text-xl">{title}</h3>
          <p className="mt-2">{text}</p>
        </li>
      ))}
    </ol>
  );
}

export function Faq({ items }: { items: [string, string][] }) {
  return (
    <div className="mt-6 max-w-3xl border-t border-line">
      {items.map(([q, a]) => (
        <details key={q} className="group border-b border-line">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
            {q}<span aria-hidden className="text-2xl group-open:rotate-45">+</span>
          </summary>
          <p className="pb-5">{a}</p>
        </details>
      ))}
    </div>
  );
}

/** Caminhão em viagem, com a marca no baú. */
export function TruckScene() {
  return (
    <svg viewBox="0 0 640 460" preserveAspectRatio="xMidYMax slice" className="block h-auto w-full lg:h-full" role="img" aria-label="Caminhão MLOG em uma estrada à beira-mar">
      <defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#5b7f8c" /><stop offset="1" stopColor="#3b5a66" /></linearGradient></defs>
      <circle cx="505" cy="118" r="62" fill="#ffe0c2" />
      <path d="M0 210q90-60 190-30t170-12 160 10 120-22v90H0z" fill="#d9641a" />
      <path d="M0 236h640v80H0z" fill="url(#sea)" />
      <path d="M40 262h120M250 280h150M470 258h110M90 296h90" stroke="#a9c3cc" strokeWidth="3" strokeLinecap="round" />
      <path d="M0 312h640v148H0z" fill="#24282c" /><path d="M0 312h640v12H0z" fill="#e8e4de" />
      <path d="M0 420h640" stroke="#fff" strokeWidth="7" strokeDasharray="54 34" />
      <ellipse cx="312" cy="382" rx="262" ry="13" fill="#121416" />
      <rect x="62" y="332" width="470" height="20" fill="#121416" />
      <rect x="56" y="136" width="336" height="200" rx="8" fill="#fff" /><path d="M56 306h336v22a8 8 0 0 1-8 8H64a8 8 0 0 1-8-8z" fill="#dcd8d2" />
      <path d="M134 262v-74l45 42 45-42v74" fill="none" stroke="#f47a20" strokeWidth="19" strokeLinejoin="round" strokeLinecap="round" />
      <g fill="#fff" stroke="#f47a20" strokeWidth="8"><circle cx="134" cy="262" r="14" /><circle cx="224" cy="262" r="14" /></g>
      <text x="254" y="262" fontSize="56" fontWeight="700" fill="#24282c" style={{ fontFamily: "var(--font-display)" }}>MLOG</text>
      <path d="M404 176h82c16 0 24 7 30 20l27 60c4 8 5 14 5 24v50a8 8 0 0 1-8 8H404z" fill="#24282c" />
      <path d="M404 306h144v24a8 8 0 0 1-8 8H404z" fill="#121416" />
      <path d="M440 194h44c9 0 13 4 17 12l21 46h-82z" fill="#b9d0d8" /><path d="M462 194h16l-18 58h-20v-10z" fill="#dfeaee" />
      <path d="M428 200v104" stroke="#4a5157" strokeWidth="3" /><rect x="436" y="266" width="22" height="6" rx="3" fill="#8d9499" />
      <rect x="532" y="284" width="16" height="16" rx="3" fill="#ffe0a8" />
      {[128, 204, 478].map((x) => (
        <g key={x}><circle cx={x} cy="348" r="35" fill="#121416" /><circle cx={x} cy="348" r="18" fill="#c9ccce" /><circle cx={x} cy="348" r="6" fill="#4a5157" /></g>
      ))}
    </svg>
  );
}
