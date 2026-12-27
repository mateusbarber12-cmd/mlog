"use client";
import { useEffect, useState, useTransition } from "react";
import { BellRing } from "lucide-react";
import { publicPushKey, removePush, savePush, testPush } from "@/lib/push-actions";
import type { FormState } from "@/lib/parse";

type State = "loading" | "unsupported" | "install" | "denied" | "off" | "on";
const LATER = "mlog-notificacoes-depois";
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const send = (s: PushSubscription) => { const k = s.toJSON().keys!; return savePush(s.endpoint, k.p256dh, k.auth); };

async function read(): Promise<State> {
  if (!supported()) {
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return apple && !matchMedia("(display-mode: standalone)").matches ? "install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
  if (Notification.permission !== "granted" || !sub) return "off";
  // Confirma o aparelho a cada visita: quem entrou por último é quem recebe.
  return (await send(sub))?.ok ? "on" : "off";
}
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Liga e desliga as notificações deste aparelho. No resumo, só aparece enquanto falta ativar. */
export function PushAlerts({ compact }: { compact?: boolean }) {
  const [state, setState] = useState<State>("loading"), [later, setLater] = useState(false), [note, setNote] = useState<FormState>({}), [busy, start] = useTransition();
  useEffect(() => {
    let live = true;
    read().catch((): State => "off").then((s) => { if (!live) return; let hide = false; try { hide = localStorage.getItem(LATER) === "1"; } catch { /* sem armazenamento */ } setLater(hide); setState(s); });
    return () => { live = false; };
  }, []);
  const turnOn = () => start(async () => {
    setNote({});
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setState(permission === "denied" ? "denied" : "off"); return; }
      const key = await publicPushKey();
      if (!key) { setNote({ error: "As notificações ainda não estão disponíveis." }); return; }
      await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const reg = await navigator.serviceWorker.ready;
      const r = await send(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
      setNote(r); if (r?.ok) setState("on");
    } catch { setNote({ error: "Não foi possível ativar neste aparelho. Confira a internet e tente de novo." }); }
  });
  const turnOff = () => start(async () => {
    const r = await removePush();
    if (r?.ok) { await (await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription())?.unsubscribe(); setState("off"); }
    setNote(r);
  });
  if (state === "loading" || (compact && (later || state === "on" || state === "unsupported" || state === "denied") && !note?.ok)) return null;
  const text: Record<Exclude<State, "loading">, string> = {
    unsupported: "Este navegador não recebe notificações. No Android, use o Chrome. No iPhone, use o aplicativo na Tela de Início.",
    install: "No iPhone, adicione o aplicativo à Tela de Início: no Safari, toque em Compartilhar e em “Adicionar à Tela de Início”. Depois abra pelo ícone e volte aqui.",
    denied: "As notificações estão bloqueadas neste aparelho. Libere a Mlog nos ajustes de notificações do celular ou do navegador e abra esta página de novo.",
    off: "Receba ofertas e novidades dos seus serviços na tela, mesmo com o aplicativo fechado.",
    on: "Este aparelho recebe os avisos na tela, mesmo com o aplicativo fechado.",
  };
  return (
    <section aria-label="Notificações no celular" className={`bg-white p-5 ${compact ? "mb-5 rounded-3xl" : "mt-4"}`}>
      <h2 className="flex items-center gap-2 text-xl"><BellRing aria-hidden className="size-5 shrink-0 text-brand-dark" />{compact ? (state === "on" ? "Pronto" : "Ative as notificações") : `Notificações na tela: ${state === "on" ? "ligadas" : "desligadas"}`}</h2>
      <p className="mt-2 text-muted">{text[state]}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {state === "off" && <button type="button" disabled={busy} onClick={turnOn} className="btn-main">{busy ? "Aguarde…" : "Ativar notificações"}</button>}
        {state === "on" && <><button type="button" disabled={busy} onClick={() => start(async () => setNote(await testPush()))} className="btn-main">{busy ? "Aguarde…" : "Enviar teste"}</button>{!compact && <button type="button" disabled={busy} onClick={turnOff} className="btn-line">Desligar</button>}</>}
        {compact && state !== "on" && <button type="button" onClick={() => { try { localStorage.setItem(LATER, "1"); } catch { /* sem armazenamento */ } setNote({}); setLater(true); }} className="min-h-11 px-2 underline underline-offset-4">Agora não</button>}
      </div>
      <p role="status" className={`${note?.error || note?.ok ? "mt-3" : ""} ${note?.error ? "text-red-800" : "font-medium"}`}>{note?.error ?? note?.ok}</p>
    </section>
  );
}
