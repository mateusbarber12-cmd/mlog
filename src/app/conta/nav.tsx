"use client";
import { Bell, Briefcase, Building2, ChartColumn, ChevronDown, CircleDollarSign, ClipboardList, Eye, EyeOff, GraduationCap, House, MessageCircle, Search, UserPlus, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

type Item = [string, string, LucideIcon];
const professionalItems: Item[] = [["/conta/inicio", "Início", House], ["/conta/ofertas", "Ofertas", Search], ["/conta/servicos", "Serviços", Briefcase], ["/conta/treinalog", "TreinaLog", GraduationCap], ["/conta/extrato", "Ganhos", Wallet]];
/** Menu do painel da empresa. No celular ficam só os cinco de `companyMain`; o resto aparece na tela inicial. */
const companyMain: Item[] = [["/conta/inicio", "Início", House], ["/conta/servicos/novo", "Contratar", UserPlus], ["/conta/servicos", "Serviços", ClipboardList], ["/conta/extrato", "Carteira", CircleDollarSign], ["/conta", "Empresa", Building2]];
const companyReports: Item = ["/conta/relatorios", "Relatórios", ChartColumn];
const companyGroups: [string, LucideIcon, [string, string][]][] = [
  ["Operacional", ClipboardList, [["/conta/servicos", "Serviços"], ["/conta/veiculos", "Veículos disponíveis"], ["/conta/favoritos", "Favoritos"], ["/conta/ocorrencias", "Ocorrências"]]],
  ["Financeiro", CircleDollarSign, [["/conta/extrato", "Carteira"], ["/conta/extrato/saldo", "Depósitos e notas"], ["/conta/extrato/reembolsos", "Reembolsos"], ["/conta/simulador", "Simular custo"]]],
  ["Empresa", Building2, [["/conta", "Dados da empresa"], ["/conta/contrato", "Contrato"], ["/conta/perfil", "Meu perfil"]]],
];
const isCurrent = (path: string, href: string) => (href === "/conta" || href === "/conta/servicos/novo" ? path === href : path.startsWith(href) && !(href === "/conta/servicos" && path === "/conta/servicos/novo"));

/** No celular fica fixo embaixo e some nas telas internas, que têm a seta de voltar. No computador, vira uma linha no topo. */
export function AccountNav() {
  const path = usePathname(), at = professionalItems.findIndex(([href]) => isCurrent(path, href) || (href === "/conta/treinalog" && path.startsWith("/conta/integracao"))), root = professionalItems.some(([href]) => href === path);
  return (
    <>
    {root && path !== "/conta/inicio" && path !== "/conta/extrato" && <Link href="/conta/ajuda" transitionTypes={["nav-forward"]} aria-label="Tirar dúvida" className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-20 grid size-13 place-items-center rounded-full bg-[#0c2a46] text-white shadow-lg transition-transform active:scale-90 motion-reduce:transform-none md:hidden"><MessageCircle aria-hidden className="size-6" strokeWidth={1.8} /></Link>}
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
    </>
  );
}

/** Lateral em grupos no computador, embaixo no celular. */
export function CompanyNav() {
  const path = usePathname();
  // O endereço mais específico ganha: em Depósitos, Extrato não fica marcado.
  const at = [...companyMain, companyReports].map(([h]) => h).concat( ...companyGroups.flatMap(([, , l]) => l.map(([h]) => h))).filter((h) => isCurrent(path, h)).sort((a, b) => b.length - a.length)[0];
  const single = "flex min-h-12 items-center gap-3 rounded-2xl! px-4 font-medium hover:bg-[#f6f6f7] aria-[current=page]:bg-peach aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark";
  return (
    <>
      <nav aria-label="Painel da empresa" className="sticky top-19 hidden max-h-[calc(100dvh-4.75rem)] overflow-y-auto p-4 text-[0.95rem] lg:block">
        {[...companyMain.slice(0, 2), companyReports].map(([href, label, Icon]) => <Link key={href} href={href} aria-current={at === href ? "page" : undefined} className={single}><Icon aria-hidden className="size-5.5" strokeWidth={1.8} />{label}</Link>)}
        {companyGroups.map(([name, Icon, links]) => (
          <details key={name} open className="group/menu mt-2 border-t border-[#eaeaea] pt-2">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 font-medium hover:bg-[#f6f6f7] [&::-webkit-details-marker]:hidden"><Icon aria-hidden className="size-5.5" strokeWidth={1.8} />{name}<ChevronDown aria-hidden className="ml-auto size-4 transition-transform group-open/menu:rotate-180 motion-reduce:transition-none" /></summary>
            <ul>{links.map(([href, label]) => <li key={href}><Link href={href} aria-current={at === href ? "page" : undefined} className="flex min-h-10 items-center rounded-xl! pl-12.5 pr-3 text-muted hover:bg-[#f6f6f7] hover:text-ink aria-[current=page]:bg-peach aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark">{label}</Link></li>)}</ul>
          </details>
        ))}
      </nav>
      <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-20 border-t border-[#e6e6e6] bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        <ul className="flex">{companyMain.map(([href, label, Icon]) => <li key={href} className="flex-1"><Link href={href} aria-current={isCurrent(path, href) ? "page" : undefined} className="group flex min-h-15 flex-col items-center justify-center gap-0.5 text-[0.68rem] text-muted transition-transform active:scale-90 motion-reduce:transform-none aria-[current=page]:font-semibold aria-[current=page]:text-brand-dark"><span className="rounded-full px-3 py-1 group-aria-[current=page]:bg-peach"><Icon aria-hidden className="size-5.5" strokeWidth={1.8} /></span>{label}</Link></li>)}</ul>
      </nav>
    </>
  );
}

const KEY = "mlog-ocultar-valores", listeners = new Set<() => void>();
let memory = false;
const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return memory; } };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Esconde os valores na tela, para mostrar o painel a outra pessoa. A escolha fica só neste aparelho. */
export function HideValues({ dark }: { dark?: boolean }) {
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  const toggle = () => { memory = !hidden; try { localStorage.setItem(KEY, hidden ? "0" : "1"); } catch { /* vale só nesta visita */ } listeners.forEach((f) => f()); };
  return <><button type="button" onClick={toggle} aria-pressed={hidden} aria-label="Esconder valores" className={`grid size-11 shrink-0 place-items-center rounded-full ${dark ? "active:bg-white/15" : "text-brand-dark hover:bg-[#f3f3f3]"}`}>{hidden ? <EyeOff aria-hidden strokeWidth={1.8} /> : <Eye aria-hidden strokeWidth={1.8} />}</button>{hidden && <style>{".app .tabular-nums{filter:blur(.45em);user-select:none}"}</style>}</>;
}

export function NoticeBell({ unread }: { unread: number }) {
  return (
    <Link href="/conta/avisos" aria-label={unread ? `Avisos, ${unread} não ${unread === 1 ? "lido" : "lidos"}` : "Avisos"} className="relative grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5">
      <Bell aria-hidden strokeWidth={1.8} />{unread > 0 && <span aria-hidden className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-semibold leading-5 text-ink">{unread > 9 ? "9+" : unread}</span>}
    </Link>
  );
}
