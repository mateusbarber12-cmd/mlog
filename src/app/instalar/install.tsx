"use client";
import { Bell, CircleCheck, Download, EllipsisVertical, LogIn, Share, SquarePlus, type LucideIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { WhatsappLink } from "@/components/whatsapp";

type Phone = "iphone" | "android";
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Step = [LucideIcon, string, string];
const last: Step[] = [[LogIn, "Abra pelo ícone e entre", "Quem ainda não tem conta toca em Criar conta grátis."], [Bell, "Ative as notificações", "É por elas que as ofertas chegam no seu celular."]];
const steps: Record<Phone, Step[]> = {
  iphone: [[Share, "Toque em Compartilhar", "É o quadrado com a seta para cima, no Safari. Em alguns iPhones, ele fica dentro dos três pontinhos."], [SquarePlus, "Escolha Adicionar à Tela de Início", "Role a lista para baixo se não aparecer. Depois, toque em Adicionar."], ...last],
  android: [[EllipsisVertical, "Toque nos três pontinhos", "Ficam no alto do Chrome, à direita."], [Download, "Toque em Instalar app", "Em alguns celulares o nome é Adicionar à tela inicial. Depois, confirme."], ...last],
};
const none = () => () => {};
const detect = (): Phone => (/iPhone|iPad|iPod/.test(navigator.userAgent) ? "iphone" : "android");
/** Navegador de dentro do Instagram ou do Facebook, que não deixa instalar. */
const inside = () => /Instagram|FBAN|FBAV/.test(navigator.userAgent);

/** Página para mandar no WhatsApp: mostra como pôr o aplicativo na tela inicial, conforme o celular. */
export function Install() {
  const found = useSyncExternalStore<Phone>(none, detect, () => "android"), trapped = useSyncExternalStore(none, inside, () => false);
  const [picked, setPicked] = useState<Phone>(), [offer, setOffer] = useState<InstallEvent>(), [done, setDone] = useState(false);
  const phone = picked ?? found;
  useEffect(() => {
    const keep = (e: Event) => { e.preventDefault(); setOffer(e as InstallEvent); }, ok = () => setDone(true);
    addEventListener("beforeinstallprompt", keep); addEventListener("appinstalled", ok);
    return () => { removeEventListener("beforeinstallprompt", keep); removeEventListener("appinstalled", ok); };
  }, []);
  const install = async () => { const e = offer!; setOffer(undefined); await e.prompt(); if ((await e.userChoice).outcome === "accepted") setDone(true); };
  return (
    <main className="app min-h-dvh bg-[#0c2a46] text-white">
      <div className="mx-auto max-w-lg">
        <div className="flex flex-col items-center px-5 pb-12 pt-8 text-center">
          <Image src="/app-192.png" alt="" width={84} height={84} className="rounded-[1.3rem] shadow-xl ring-1 ring-white/20" />
          <h1 className="mt-4 text-2xl!">Instale o Mlog Conecta</h1><p className="mt-1.5 text-[#dbe4ec]">Cargas e diárias na Bahia, direto no seu celular.</p></div>
        <div className="min-h-[60dvh] rounded-t-[1.75rem] bg-sheet px-4 pb-10 pt-5 text-ink">
          {trapped && <p role="note" className="mb-4 rounded-2xl border border-[#f3c9a6] bg-peach p-4">Você está no navegador do Instagram ou do Facebook. Toque nos três pontinhos e em <strong>Abrir no navegador</strong> para conseguir instalar.</p>}
          {done ? <p role="status" className="card mb-4 flex items-center gap-3 p-4 font-medium"><CircleCheck aria-hidden className="size-6 shrink-0 text-[#0b6455]" />Pronto! Procure o ícone do Mlog Conecta no seu celular.</p>
            : offer && phone === "android" && <button type="button" onClick={install} className="btn-main mb-4 w-full"><Download aria-hidden className="size-5" />Instalar agora</button>}
          <div role="group" aria-label="Qual é o seu celular?" className="flex rounded-full bg-[#e4eaf0] p-1">{([["iphone", "iPhone"], ["android", "Android"]] as const).map(([v, label]) => <button key={v} type="button" aria-pressed={phone === v} onClick={() => setPicked(v)} className="min-h-11 flex-1 rounded-full aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:shadow-sm">{label}</button>)}</div>
          <ol className="mt-4 grid gap-2.5">{steps[phone].map(([Icon, title, text], i) => <li key={title} className="flex items-center gap-3.5 rounded-2xl border border-[#e3e8ee] bg-white p-4"><span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-peach text-brand-dark"><Icon className="size-5.5" strokeWidth={1.8} /></span><span><span className="block font-semibold">{i + 1}. {title}</span><span className="mt-0.5 block text-sm text-muted">{text}</span></span></li>)}</ol>
          <p className="mt-6 flex flex-wrap items-center justify-center gap-3 text-muted">Não conseguiu?<WhatsappLink text="Olá! Preciso de ajuda para instalar o Mlog Conecta no celular.">Falar com a Mlog</WhatsappLink></p>
          <Link href="/login" className="mt-3 flex min-h-11 items-center justify-center text-muted underline underline-offset-4">Usar no navegador</Link>
        </div>
      </div>
    </main>
  );
}
