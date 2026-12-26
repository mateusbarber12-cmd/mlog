/** Blocos usados nas páginas públicas. */
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { APP_NAME } from "@/lib/brand";

export function Steps({ items }: { items: [LucideIcon, string, string][] }) {
  return (
    <ol className="mt-12 grid gap-9 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(([Icon, title, text]) => (
        <li key={title} className="max-lg:flex max-lg:gap-5">
          <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-peach text-brand-dark"><Icon strokeWidth={1.6} /></span>
          <div><h3 className="lg:mt-5">{title}</h3><p className="mt-1.5 leading-relaxed text-muted">{text}</p></div>
        </li>
      ))}
    </ol>
  );
}

export function Checks({ items }: { items: string[] }) {
  return <ul className="mt-6 space-y-3">{items.map((x) => <li key={x} className="flex gap-3"><Check aria-hidden className="mt-0.5 size-5 shrink-0 text-brand-dark" />{x}</li>)}</ul>;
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
      <div className="flex flex-col items-start justify-between gap-7 rounded-3xl bg-peach p-8 md:flex-row md:items-center md:p-14">
        <h2 className="max-w-xl">{title}</h2><Link href={href} className="btn-main shrink-0">{button}</Link>
      </div>
    </section>
  );
}

/** Foto de apoio. Fonte e licença em docs/fotos.md. */
export function Photo({ src, alt }: { src: StaticImageData; alt: string }) {
  return <Image src={src} alt={alt} preload sizes="(min-width: 1024px) 540px, 100vw" className="h-[300px] w-full rounded-[2.5rem] object-cover sm:h-[440px]" />;
}

const offers = [
  ["Motorista por diária", "Salvador", "5 dias, caminhão truck", "R$ 250,00 por dia"],
  ["Motorista por viagem", "Salvador para Ilhéus", "1 viagem, van", "R$ 320,00"],
  ["Auxiliar de logística", "Feira de Santana", "2 dias, separação e carga", "R$ 140,00 por dia"],
];

/** Tela do aplicativo com ofertas de exemplo. */
export function Phone({ className = "" }: { className?: string }) {
  return (
    <div role="img" aria-label={`Exemplo da tela de ofertas do ${APP_NAME} no celular`} className={`w-[262px] rounded-[2.4rem] border border-[#dfe2e4] bg-white p-2.5 shadow-[0_24px_50px_-18px_rgb(36_40_44/0.28)] ${className}`}>
      <div aria-hidden className="h-[484px] overflow-hidden rounded-[1.9rem] bg-[#f3f3f3] text-[13px] leading-snug">
        <div className="bg-white px-4 pb-3 pt-4"><p className="text-muted">{APP_NAME} (exemplo)</p><p className="text-lg font-semibold tracking-tight">Ofertas para você</p></div>
        <div className="grid gap-2.5 p-3">
          {offers.map(([kind, place, detail, price], i) => (
            <div key={kind} className="rounded-2xl bg-white p-3.5">
              <p className="font-medium">{kind}</p><p className="text-muted">{place}</p><p className="text-muted">{detail}</p>
              <p className="mt-1.5 text-[15px] font-semibold">{price}</p>
              {i === 0 && <p className="mt-2.5 rounded-full bg-brand py-2 text-center font-medium">Tenho interesse</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
