import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { dateTime, phone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { updateContact } from "./actions";

const kinds: Record<string, string> = { company: "Empresa", driver: "Motorista", helper: "Ajudante", candidate: "Candidato a vaga", other: "Outro", outsourcing: "Cotação de terceirização" };
const groups = { todos: ["Todos", []], cotacoes: ["Cotações", ["outsourcing"]], empresas: ["Empresas", ["company"]], vagas: ["Banco de talentos", ["candidate"]], profissionais: ["Motoristas e ajudantes", ["driver", "helper"]] } as const;
const statuses = { new: "Novos", in_progress: "Em atendimento", closed: "Encerrados" } as const;
type Status = keyof typeof statuses;
const PAGE = 20;
const next: Record<Status, [Status, string][]> = {
  new: [["in_progress", "Iniciar atendimento"], ["closed", "Encerrar"]],
  in_progress: [["closed", "Encerrar"]],
  closed: [["in_progress", "Reabrir"]],
};

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; tipo?: string; pagina?: string }> }) {
  await requireStaff("admin", "operations");
  const q = await searchParams;
  const status: Status = q.status && q.status in statuses ? (q.status as Status) : "new";
  const group = (q.tipo && Object.hasOwn(groups, q.tipo) ? q.tipo : "todos") as keyof typeof groups;
  const link = (s: Status, g: string, p = 1) => `?status=${s}&tipo=${g}${p > 1 ? `&pagina=${p}` : ""}`;
  const page = Math.max(1, Math.trunc(Number(q.pagina)) || 1);
  let query = (await createClient()).from("contact_requests").select("*").eq("status", status);
  if (groups[group][1].length) query = query.in("kind", [...groups[group][1]]);
  const { data, error } = await query.order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE, page * PAGE);
  if (error) throw error;
  const rows = data.slice(0, PAGE);
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl">Contatos do site</h1>
      <nav aria-label="Situação" className="mt-5 flex gap-1 overflow-x-auto">
        {(Object.keys(statuses) as Status[]).map((s) => (
          <Link key={s} href={link(s, group)} aria-current={s === status ? "page" : undefined}
            className="flex min-h-11 shrink-0 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{statuses[s]}</Link>
        ))}
      </nav>
      <nav aria-label="Tipo de contato" className="mt-2 flex gap-1 overflow-x-auto">
        {Object.entries(groups).map(([g, [label]]) => (
          <Link key={g} href={link(status, g)} aria-current={g === group ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-md px-4 aria-[current=page]:bg-white aria-[current=page]:font-semibold">{label}</Link>
        ))}
      </nav>
      {rows.length === 0 && <p className="mt-4 bg-white p-10 text-center text-muted">Nenhum contato nesta situação.</p>}
      <ul className="mt-4 grid gap-3">
        {rows.map((c) => (
          <li key={c.id} className="bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="text-xl">{c.company_name || c.name}</h2><span className="text-sm text-muted">{dateTime(c.created_at)}</span>
            </div>
            <p>{[kinds[c.kind], c.company_name && c.name, c.city].filter(Boolean).join(" · ")}</p>
            <p className="mt-2 flex flex-wrap gap-x-5"><a className="underline" href={`tel:+55${c.phone}`}>{phone(c.phone)}</a><a className="break-all underline" href={`mailto:${c.email}`}>{c.email}</a></p>
            {c.quote_services && <dl className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
              {[["Serviços", c.quote_services.join(", ")], ["Pessoas", c.quote_people], ["Escala", c.quote_schedule], ["Início", c.quote_start]].map(([k, v]) => <div key={k} className="sm:contents"><dt className="text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}
            </dl>}
            {c.message && <p className="mt-3 whitespace-pre-line break-words">{c.message}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {next[status].map(([to, label], i) => (
                <form key={to} action={updateContact}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value={to} /><button className={i ? "btn-line" : "btn-dark"}>{label}</button></form>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-between">
        {page > 1 ? <Link className="btn-line" href={link(status, group, page - 1)}>Mais recentes</Link> : <span />}
        {data.length > PAGE && <Link className="btn-line" href={link(status, group, page + 1)}>Mais antigos</Link>}
      </div>
    </div>
  );
}
