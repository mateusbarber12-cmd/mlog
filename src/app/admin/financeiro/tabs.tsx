"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";

const css = "flex min-h-11 shrink-0 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white";
function Tabs() {
  const path = usePathname(), pros = useSearchParams().get("lista") === "profissionais";
  const extra = ["/carteira", "/reembolsos", "/parceiro", "/pedidos", "/notas", "/repasses", "/conciliacao", "/relatorios"].findIndex((x) => path.endsWith(x));
  const tab = extra >= 0 ? extra + 3 : path.includes("/empresa/") || (path.endsWith("/contas") && !pros) ? 1 : path.includes("/profissional/") || path.endsWith("/contas") ? 2 : 0;
  return [["/admin/financeiro", "Extrato geral"], ["/admin/financeiro/contas?lista=empresas", "Saldos das empresas"], ["/admin/financeiro/contas?lista=profissionais", "Saldos dos profissionais"], ["/admin/financeiro/carteira", "Carteira"], ["/admin/financeiro/reembolsos", "Reembolsos"], ["/admin/financeiro/parceiro", "Parceiro"], ["/admin/financeiro/pedidos", "Pedidos de depósito"], ["/admin/financeiro/notas", "Notas"], ["/admin/financeiro/repasses", "Pagamentos"], ["/admin/financeiro/conciliacao", "Conciliação"], ["/admin/financeiro/relatorios", "Relatórios"]]
    .map(([href, label], i) => <Link key={href} href={href} aria-current={i === tab ? "page" : undefined} className={css}>{label}</Link>);
}
export const FinanceTabs = () => <nav aria-label="Financeiro" className="mb-5 flex gap-1 overflow-x-auto md:flex-wrap"><Suspense><Tabs /></Suspense></nav>;
