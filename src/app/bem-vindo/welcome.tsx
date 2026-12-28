"use client";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ganhos from "@/assets/app-ganhos.png";
import ofertas from "@/assets/app-ofertas.png";
import servico from "@/assets/app-servico.png";
import equipe from "@/assets/equipe.jpg";
import { SEEN } from "./seen";

const slides: { title: string; text: string; image: StaticImageData; alt: string; photo?: boolean }[] = [
  { title: "Seu próximo serviço está na Bahia", text: "Diárias, viagens e cargas para motoristas, ajudantes e transportadores autônomos.", image: equipe, alt: "Equipe com uniforme da Mlog", photo: true },
  { title: "Veja o valor antes de aceitar", text: "Cada oferta mostra o valor, a cidade, o horário e o que foi combinado.", image: ofertas, alt: "Tela de ofertas do aplicativo" },
  { title: "Tudo pelo celular", text: "Registre o início, envie o comprovante e fale com a empresa.", image: servico, alt: "Tela de um serviço no aplicativo" },
  { title: "Saiba o que tem a receber", text: "Acompanhe cada valor, suas diárias feitas e suas avaliações.", image: ganhos, alt: "Tela de ganhos do aplicativo" },
];

/** Abertura do aplicativo: quatro telas que passam para o lado. */
export function Welcome() {
  const box = useRef<HTMLUListElement>(null), [at, setAt] = useState(0), last = at === slides.length - 1;
  useEffect(() => { try { localStorage.setItem(SEEN, "1"); } catch { /* sem armazenamento */ } }, []);
  const next = () => box.current!.scrollTo({ left: (at + 1) * box.current!.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return (
    <main className="app relative mx-auto flex h-dvh max-w-lg flex-col overflow-hidden bg-[#0c2a46] text-white">
      <h1 className="sr-only">Conheça o MotoristaLog</h1>
      <Link href="/login" className="absolute right-3 top-[max(.75rem,env(safe-area-inset-top))] z-10 flex min-h-11 items-center rounded-full bg-[#0c2a46]/70 px-5 font-medium">Pular</Link>
      <ul ref={box} aria-label="Apresentação" onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className="no-bar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
        {slides.map((s, i) => (
          <li key={s.title} className="flex w-full shrink-0 snap-center snap-always flex-col">
            <div className="relative min-h-0 flex-1 overflow-hidden">
              {s.photo ? <><Image src={s.image} alt={s.alt} fill sizes="32rem" priority className="object-cover object-top" /><span aria-hidden className="absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-[#0c2a46]" /></>
                : <><span aria-hidden className="absolute left-1/2 top-[18%] size-[26rem] -translate-x-1/2 rounded-full bg-brand" /><Image src={s.image} alt={s.alt} sizes="17rem" loading={i === 1 ? "eager" : "lazy"} className={`absolute left-1/2 top-20 w-[17rem] max-w-[70%] -translate-x-1/2 rounded-[2rem] border-[6px] border-white shadow-2xl transition-transform duration-500 motion-reduce:transition-none ${i === at ? "" : "translate-y-10 scale-95"}`} /><span aria-hidden className="absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-[#0c2a46]" /></>}
            </div>
            <div className="px-7 pt-3"><h2 className="flex min-h-[4.2rem] items-end text-[1.75rem]!">{s.title}</h2><p className="mt-3 min-h-[4.5rem] text-[#dbe4ec]">{s.text}</p></div>
          </li>
        ))}
      </ul>
      <div className="px-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
        <p className="sr-only" aria-live="polite">Tela {at + 1} de {slides.length}</p>
        <div aria-hidden className="mb-5 flex gap-2">{slides.map((s, i) => <span key={s.title} className={`h-2 rounded-full transition-all motion-reduce:transition-none ${i === at ? "w-8 bg-brand" : "w-2 bg-white/40"}`} />)}</div>
        {last ? <Link href="/criar-conta?perfil=profissional" className="btn-main w-full">Criar conta grátis</Link> : <button type="button" onClick={next} className="btn-main w-full">Continuar</button>}
        <Link href="/login" className="mt-2 flex min-h-11 items-center justify-center font-medium underline underline-offset-4">Já tenho conta</Link>
        <p className="mt-1 text-center text-xs text-[#c9d5e0]">Telas com dados de exemplo. O cadastro não garante trabalho.</p>
      </div>
    </main>
  );
}
