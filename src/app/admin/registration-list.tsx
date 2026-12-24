import Link from "next/link";
import { Badge, kindLabels, statusLabels, type Status } from "@/components/registration";
import { requireStaff } from "@/lib/auth";
import { cnpj, cpf, day } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const PAGE = 20;
export type ListQuery = Promise<{ status?: string; busca?: string; pagina?: string }>;

export async function RegistrationList({ table, searchParams }: { table: "companies" | "professionals"; searchParams: ListQuery }) {
  const account = await requireStaff();
  const q = await searchParams;
  const company = table === "companies", base = company ? "/admin/empresas" : "/admin/profissionais";
  const status = q.status && q.status in statusLabels ? (q.status as Status) : "";
  const search = (q.busca ?? "").replace(/[^\p{L}\p{N} &-]/gu, "").trim().slice(0, 80);
  const page = Math.max(1, Math.trunc(Number(q.pagina)) || 1);
  let query = (await createClient()).from(table).select("*").order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE, page * PAGE);
  if (status) query = query.eq("status", status);
  if (search) {
    const code = (q.busca ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const names = company ? `legal_name.ilike.%${search}%,trade_name.ilike.%${search}%` : `full_name.ilike.%${search}%`;
    query = query.or(code ? `${names},${company ? "cnpj" : "cpf"}.like.${code}%` : names);
  }
  const { data, error } = await query;
  if (error) throw error;
  const link = (o: Record<string, string>) => `${base}?${new URLSearchParams(Object.entries({ status, busca: search, ...o }).filter(([, v]) => v))}`;
  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">{company ? "Empresas" : "Motoristas e ajudantes"}</h1>
        {account.roles.some((r) => r !== "finance") && <Link href={`${base}/${company ? "nova" : "novo"}`} className="btn-main">{company ? "Cadastrar empresa" : "Cadastrar profissional"}</Link>}</div>
      <nav aria-label="Situação" className="mt-5 flex gap-1 overflow-x-auto">
        {[["", "Todos"], ...Object.entries(statusLabels)].map(([v, label]) => <Link key={v} href={link({ status: v })} aria-current={v === status ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-md px-4 font-medium aria-[current=page]:bg-ink aria-[current=page]:text-white">{label}</Link>)}
      </nav>
      <form className="mt-4 flex gap-2"><input type="hidden" name="status" value={status} /><input name="busca" aria-label={company ? "Buscar por nome ou CNPJ" : "Buscar por nome ou CPF"} placeholder={company ? "Nome ou CNPJ" : "Nome ou CPF"} defaultValue={search} className="field max-w-sm" /><button className="btn-line">Buscar</button></form>
      {data.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum cadastro encontrado.</p>}
      <ul className="mt-4 divide-y divide-line bg-white">
        {data.slice(0, PAGE).map((r) => (
          <li key={r.id}><Link href={`${base}/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-soft">
            <span><span className="block text-lg font-semibold">{company ? r.trade_name || r.legal_name : r.full_name}</span>
              <span className="text-muted">{[company ? cnpj(r.cnpj) : cpf(r.cpf), !company && r.kinds.map((k: string) => kindLabels[k]).join(" e "), r.city, `desde ${day(r.created_at)}`].filter(Boolean).join(" · ")}</span></span>
            <Badge status={r.status} label={statusLabels[r.status as Status]} /></Link></li>
        ))}
      </ul>
      <div className="mt-5 flex justify-between">{page > 1 ? <Link className="btn-line" href={link({ pagina: String(page - 1) })}>Mais recentes</Link> : <span />}{data.length > PAGE && <Link className="btn-line" href={link({ pagina: String(page + 1) })}>Mais antigos</Link>}</div>
    </div>
  );
}
