import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { dateTime, phone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { updateContact } from "./actions";

const kinds: Record<string, string> = { company: "Empresa", driver: "Motorista", helper: "Ajudante ou auxiliar", other: "Outro" };
const statuses = { new: "Novos", in_progress: "Em atendimento", closed: "Encerrados" } as const;
type Status = keyof typeof statuses;
const PAGE = 20;
const next: Record<Status, [Status, string][]> = {
  new: [["in_progress", "Iniciar atendimento"], ["closed", "Encerrar"]],
  in_progress: [["closed", "Encerrar"]],
  closed: [["in_progress", "Reabrir"]],
};

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; pagina?: string }> }) {
  await requireStaff("admin", "operations");
  const q = await searchParams;
  const status: Status = q.status && q.status in statuses ? (q.status as Status) : "new";
  const page = Math.max(1, Math.trunc(Number(q.pagina)) || 1);
  const { data, error } = await (await createClient()).from("contact_requests").select("*").eq("status", status)
    .order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE, page * PAGE);
  if (error) throw error;
  const rows = data.slice(0, PAGE);
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl">Contatos do site</h1>
      <nav aria-label="Situação" className="mt-5 flex gap-1 overflow-x-auto">
        {(Object.keys(statuses) as Status[]).map((s) => (
          <Link key={s} href={`?status=${s}`} aria-current={s === status ? "page" : undefined}
            className="flex min-h-11 shrink-0 items-center rounded-md px-4 font-medium aria-[current=page]:bg-ink aria-[current=page]:text-white">{statuses[s]}</Link>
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
        {page > 1 ? <Link className="btn-line" href={`?status=${status}&pagina=${page - 1}`}>Mais recentes</Link> : <span />}
        {data.length > PAGE && <Link className="btn-line" href={`?status=${status}&pagina=${page + 1}`}>Mais antigos</Link>}
      </div>
    </div>
  );
}
