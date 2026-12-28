import Link from "next/link";
import { FavoriteButton } from "@/components/favorite";
import { levelOf } from "@/lib/levels";
import { createClient } from "@/lib/supabase/server";
import { workText } from "@/lib/work";
import { requireMember } from "../access";

type Favorite = { id: string; name: string; city: string | null; kinds: string[]; points: number; days: number; trips: number; rating: number | null; here: number };
const kinds: Record<string, string> = { driver: "Motorista", helper: "Ajudante", carrier: "Transportador com veículo" };

/** Quem a empresa quer chamar de novo. Na publicação, estas pessoas aparecem primeiro. */
export default async function Page() {
  await requireMember("company");
  const { data, error } = await (await createClient()).rpc("my_favorites");
  if (error) throw error;
  const rows = data as Favorite[];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3"><h1>Favoritos</h1><Link href="/conta/servicos/novo" className="btn-main">Publicar serviço</Link></div>
      <p className="mt-2 text-muted">Depois de publicar, os favoritos que podem fazer o serviço aparecem primeiro. Toque em Convidar para chamar.</p>
      {rows.length === 0 && <p className="mt-5 bg-white p-8 text-muted">Nenhum favorito ainda. Abra um serviço e toque em Salvar nos favoritos, ao lado do profissional.</p>}
      <ul className="mt-5 grid gap-4 md:grid-cols-2">{rows.map((p) => (
        <li key={p.id} className="flex flex-col bg-white p-5"><h2 className="text-xl!">{p.name}</h2><p className="text-muted">{[p.kinds.map((k) => kinds[k]).join(" e "), p.city].filter(Boolean).join(", ")}</p>
          <p className="mt-3">{levelOf(p.points).name}, {p.points} pontos, {p.rating ? `nota ${Number(p.rating).toLocaleString("pt-BR")}` : "sem avaliação"}</p><p>{workText(p)}. {p.here === 1 ? "1 serviço" : `${p.here} serviços`} na sua empresa.</p>
          <div className="mt-auto"><FavoriteButton id={p.id} name={p.name} on /></div></li>))}</ul>
    </>
  );
}
