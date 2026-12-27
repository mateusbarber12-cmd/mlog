/** Blocos usados nas páginas públicas. */
import { BriefcaseBusiness, CalendarDays, Check, ChevronDown, MapPin, type LucideIcon } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";

const tones = ["bg-[#ffe6d3] text-[#a84300]", "bg-[#dfeaf5] text-[#17466f]", "bg-[#d9f0ea] text-[#0b6455]", "bg-[#fcedc2] text-[#735000]"];

/** Cartões com ícone colorido. Viram lista numerada quando são etapas. */
export function Steps({ items, plain }: { items: [LucideIcon, string, string][]; plain?: boolean }) {
  const List = plain ? "ul" : "ol";
  return (
    <List className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
      {items.map(([Icon, title, text], i) => (
        <li key={title} className="rounded-3xl border border-[#e4e6e8] bg-white p-6 max-sm:flex max-sm:gap-5 md:p-7">
          <span aria-hidden className={`grid size-14 shrink-0 place-items-center rounded-2xl ${tones[i % 4]}`}><Icon className="size-7" strokeWidth={1.8} /></span>
          <div><h3 className="sm:mt-6">{title}</h3><p className="mt-2 leading-relaxed text-muted">{text}</p></div>
        </li>
      ))}
    </List>
  );
}

export function Checks({ items }: { items: string[] }) {
  return <ul className="mt-6 space-y-3">{items.map((x) => <li key={x} className="flex gap-3"><span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand text-ink"><Check className="size-4" strokeWidth={3} /></span>{x}</li>)}</ul>;
}

export function Faq({ title, items }: { title: string; items: [string, string][] }) {
  return (
    <section className="wrap band grid gap-8 lg:grid-cols-[1fr_1.7fr]">
      <h2>{title}</h2>
      <div>
        {items.map(([q, a]) => (
          <details key={q} className="group border-b border-[#e6e6e6]">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
              {q}<ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
            </summary>
            <p className="pb-6 pr-8 leading-relaxed text-muted">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Closing({ title, href, button }: { title: string; href: string; button: string }) {
  return (
    <section className="wrap pb-16 md:pb-24">
      <div className="flex flex-col items-start justify-between gap-7 rounded-[2rem] bg-[#0c2a46] p-8 text-white md:flex-row md:items-center md:rounded-[3rem] md:p-16">
        <h2 className="max-w-xl">{title}</h2><Link href={href} className="btn-main shrink-0">{button}</Link>
      </div>
    </section>
  );
}

/** Foto de apoio. Fonte e licença em docs/fotos.md. */
export function Photo({ src, alt }: { src: StaticImageData; alt: string }) {
  return <Image src={src} alt={alt} preload sizes="(min-width: 1024px) 540px, 100vw" className="h-[300px] w-full rounded-[2.5rem] object-cover sm:h-[440px]" />;
}

/** Tela real do aplicativo, capturada com dados de exemplo. */
export function AppScreen({ src, alt, preload, className = "w-[262px]" }: { src: StaticImageData; alt: string; preload?: boolean; className?: string }) {
  return (
    <div className={`shrink-0 rounded-[2.4rem] border border-[#dfe2e4] bg-white p-2.5 shadow-[0_24px_50px_-18px_rgb(36_40_44/0.28)] ${className}`}>
      <Image src={src} alt={alt} preload={preload} sizes="262px" className="h-auto w-full rounded-[1.9rem]" />
    </div>
  );
}

/** Exemplo de oferta, no formato do aplicativo. */
export function OfferCard({ pay, total, dates, place, role, className = "" }: { pay: string; total: string; dates: string; place: string; role: string; className?: string }) {
  return (
    <div className={`w-[17.5rem] whitespace-nowrap rounded-2xl bg-white p-4 text-sm shadow-[0_18px_40px_-14px_rgb(12_42_70/0.4)] ${className}`}>
      <p className="flex items-baseline justify-between gap-3"><span><strong className="text-xl font-semibold">{pay}</strong> por dia</span><span className="font-semibold text-[#0b6455]">{total}</span></p>
      <p className="mt-2 flex items-center gap-2 text-muted"><CalendarDays aria-hidden className="size-4 text-[#17466f]" />{dates}</p>
      <p className="mt-1 flex items-center gap-2 text-muted"><MapPin aria-hidden className="size-4 text-[#17466f]" />{place}</p>
      <p className="mt-1 flex items-center gap-2 font-medium"><BriefcaseBusiness aria-hidden className="size-4 text-[#17466f]" />{role}</p>
    </div>
  );
}

/** Foto grande que encosta na borda do painel, com um canto bem aberto. */
export function HeroPhoto({ src, alt, position = "object-center" }: { src: StaticImageData; alt: string; position?: string }) {
  return <div className="min-h-[340px] overflow-hidden rounded-[2rem] rounded-tl-[7rem] sm:min-h-[460px] md:rounded-[3.5rem] md:rounded-tl-[12rem] lg:min-h-[640px]"><Image src={src} alt={alt} preload sizes="(min-width: 1024px) 680px, 100vw" className={`h-[340px] w-full object-cover sm:h-[460px] lg:h-full ${position}`} /></div>;
}
