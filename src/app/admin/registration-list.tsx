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
  const ops = account.roles.some((r) => r !== "finance");
  const [{ data, error }, unfinished] = await Promise.all([query, ops ? (await createClient()).rpc("unfinished_signups") : null]);
  if (error) throw error;
  if (unfinished?.error) throw unfinished.error;
  const stopped = ((unfinished?.data ?? []) as { kind: string }[]).filter((x) => (x.kind === "company") === company).length;
  const link = (o: Record<string, string>) => `${base}?${new URLSearchParams(Object.entries({ status, busca: search, ...o }).filter(([, v]) => v))}`;
  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">{company ? "Empresas" : "Profissionais"}</h1>
        {ops && <Link href={`${base}/${company ? "nova" : "novo"}`} className="btn-main max-lg:w-full">{company ? "Cadastrar empresa" : "Cadastrar profissional"}</Link>}</div>
      {stopped > 0 && <Link href="/admin/cadastros-incompletos" className="mt-4 flex min-h-14 flex-wrap items-center justify-between gap-x-4 border-l-4 border-brand bg-white px-5 py-3"><span className="font-medium">{stopped === 1 ? "1 pessoa criou conta e não terminou o cadastro." : `${stopped} pessoas criaram conta e não terminaram o cadastro.`}</span><span className="underline">Ver lista</span></Link>}
      <nav aria-label="Situação" className="mt-5 flex gap-1 overflow-x-auto">
        {[["", "Todos"], ...Object.entries(statusLabels)].map(([v, label]) => <Link key={v} href={link({ status: v })} aria-current={v === status ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{label}</Link>)}
      </nav>
      <form className="mt-4 flex gap-2"><input type="hidden" name="status" value={status} /><input name="busca" aria-label={company ? "Buscar por nome ou CNPJ" : "Buscar por nome ou CPF"} placeholder={company ? "Nome ou CNPJ" : "Nome ou CPF"} defaultValue={search} className="field max-w-sm" /><button className="btn-line">Buscar</button></form>
      {data.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum cadastro encontrado.</p>}
      <ul className="mt-4 divide-y divide-line bg-white">
        {data.slice(0, PAGE).map((r) => (
          <li key={r.id}><Link href={`${base}/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 hover:bg-soft">
            <span><span className="block text-lg font-semibold">{company ? r.trade_name || r.legal_name : r.full_name}</span>
              <span className="text-muted">{[company ? cnpj(r.cnpj) : cpf(r.cpf), !company && r.kinds.map((k: string) => kindLabels[k]).join(", "), r.city, `desde ${day(r.created_at)}`].filter(Boolean).join(" · ")}</span></span>
            <Badge status={r.status} label={statusLabels[r.status as Status]} /></Link></li>
        ))}
      </ul>
      <div className="mt-5 flex justify-between">{page > 1 ? <Link className="btn-line" href={link({ pagina: String(page - 1) })}>Mais recentes</Link> : <span />}{data.length > PAGE && <Link className="btn-line" href={link({ pagina: String(page + 1) })}>Mais antigos</Link>}</div>
    </div>
  );
}
