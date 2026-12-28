"use client";
import { AlertTriangle, Bell, Briefcase, Building2, ChartColumn, CircleDollarSign, ClipboardList, Eye, EyeOff, FileSignature, GraduationCap, House, Search, Star, Truck, UserPlus, UserRound, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

type Item = [string, string, LucideIcon];
const professionalItems: Item[] = [["/conta/inicio", "Início", House], ["/conta/ofertas", "Ofertas", Search], ["/conta/servicos", "Serviços", Briefcase], ["/conta/treinalog", "TreinaLog", GraduationCap], ["/conta/extrato", "Ganhos", Wallet]];
/** Os cinco marcados aparecem no menu do celular. O resto fica na tela inicial. */
const companyItems: [...Item, boolean][] = [["/conta/inicio", "Início", House, true], ["/conta/servicos/novo", "Contratar", UserPlus, true], ["/conta/veiculos", "Veículos", Truck, false], ["/conta/favoritos", "Favoritos", Star, false], ["/conta/servicos", "Serviços", ClipboardList, true], ["/conta/ocorrencias", "Ocorrências", AlertTriangle, false], ["/conta/extrato", "Carteira", CircleDollarSign, true], ["/conta/contrato", "Contrato", FileSignature, false], ["/conta/relatorios", "Relatórios", ChartColumn, false], ["/conta", "Empresa", Building2, true], ["/conta/perfil", "Meu perfil", UserRound, false]];
const isCurrent = (path: string, href: string) => (href === "/conta" || href === "/conta/servicos/novo" ? path === href : path.startsWith(href) && !(href === "/conta/servicos" && path === "/conta/servicos/novo"));

/** No celular fica fixo embaixo e some nas telas internas, que têm a seta de voltar. No computador, vira uma linha no topo. */
export function AccountNav() {
  const path = usePathname(), at = professionalItems.findIndex(([href]) => isCurrent(path, href) || (href === "/conta/treinalog" && path.startsWith("/conta/integracao"))), root = professionalItems.some(([href]) => href === path);
  return (
    <nav aria-label="Minha conta" style={{ viewTransitionName: "app-nav" }} className={`fixed inset-x-0 bottom-0 z-20 border-t border-[#e3e8ee] bg-white pb-[env(safe-area-inset-bottom)] md:static md:border-b md:border-t-0 md:py-2 ${root ? "" : "max-md:hidden"}`}>
      <ul className="mx-auto flex max-w-5xl md:gap-1 md:px-4">
        {professionalItems.map(([href, label, Icon], i) => (
          <li key={href} className="min-w-0 flex-1 md:flex-none">
            <Link href={href} transitionTypes={at < 0 || i === at ? undefined : [i > at ? "nav-forward" : "nav-back"]} aria-current={i === at ? "page" : undefined}
              className="group flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.7rem] text-muted transition-transform active:scale-90 aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark motion-reduce:transform-none md:min-h-11 md:flex-row md:gap-2 md:rounded-full md:px-4 md:text-base md:aria-[current=page]:bg-peach">
              <span className="rounded-full px-3 py-1 group-aria-[current=page]:bg-peach md:p-0"><Icon aria-hidden className="size-5.5 md:size-5" strokeWidth={1.8} /></span>{label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Menu do painel da empresa: lateral no computador, embaixo no celular. */
export function CompanyNav() {
  const path = usePathname();
  return (
    <nav aria-label="Painel da empresa" className="max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:border-t max-lg:border-[#e6e6e6] max-lg:bg-white max-lg:pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-19 lg:p-4">
      <ul className="flex lg:flex-col lg:gap-1">
        {companyItems.map(([href, label, Icon, main]) => (
          <li key={href} className={main ? "max-lg:flex-1" : "max-lg:hidden"}>
            <Link href={href} aria-current={isCurrent(path, href) ? "page" : undefined}
              className="group flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs text-muted hover:text-ink aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-2xl! lg:px-4 lg:text-[0.95rem] lg:hover:bg-[#f6f6f7] lg:aria-[current=page]:bg-peach">
              <span className="rounded-full px-3 py-1 group-aria-[current=page]:bg-peach lg:p-0"><Icon aria-hidden className="size-5.5" strokeWidth={1.8} /></span>{label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const KEY = "mlog-ocultar-valores", listeners = new Set<() => void>();
let memory = false;
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return memory; } };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Esconde os valores na tela, para mostrar o painel a outra pessoa. A escolha fica só neste aparelho. */
export function HideValues() {
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  const toggle = () => { memory = !hidden; try { localStorage.setItem(KEY, hidden ? "0" : "1"); } catch { /* vale só nesta visita */ } listeners.forEach((f) => f()); };
  return <><button type="button" onClick={toggle} aria-pressed={hidden} aria-label="Esconder valores" className="grid size-12 place-items-center rounded-full text-brand-dark hover:bg-[#f3f3f3]">{hidden ? <EyeOff aria-hidden strokeWidth={1.8} /> : <Eye aria-hidden strokeWidth={1.8} />}</button>{hidden && <style>{".app .tabular-nums{filter:blur(.45em);user-select:none}"}</style>}</>;
}

export function NoticeBell({ unread }: { unread: number }) {
  return (
    <Link href="/conta/avisos" aria-label={unread ? `Avisos, ${unread} não ${unread === 1 ? "lido" : "lidos"}` : "Avisos"} className="relative grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5">
      <Bell aria-hidden strokeWidth={1.8} />{unread > 0 && <span aria-hidden className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-semibold leading-5 text-ink">{unread > 9 ? "9+" : unread}</span>}
    </Link>
  );
}
