"use client";
import { ChevronLeft, CircleHelp, Star } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { NoticeBell } from "./nav";
import { screenOf } from "./tabs";

const icon = "grid size-11 shrink-0 place-items-center rounded-full active:bg-white/15";
type Props = { id: string; name: string; photo: number | null; rating: number | null; unread: number };
/** Barra do topo do aplicativo: saudação no início, título nas abas e seta de voltar nas telas internas. */
export function AppBar({ id, name, photo, rating, unread }: Props) {
  const path = usePathname(), home = path === "/conta/inicio", s = screenOf(path);
  return (
    <header data-own-title={home || s.own ? "" : undefined} style={{ viewTransitionName: "app-top" }} className="sticky top-[env(safe-area-inset-top)] z-20 bg-[#0c2a46] text-white">
      <div className="mx-auto flex min-h-16 max-w-5xl items-center gap-2 px-3">
        {s.back && !home ? <><Link href={s.back} transitionTypes={["nav-back"]} aria-label="Voltar" className={icon}><ChevronLeft aria-hidden className="size-7" /></Link><p className="min-w-0 flex-1 truncate text-center font-semibold">{s.title}</p><span className="size-11 shrink-0" /></>
          : <>
            <Link href="/conta" transitionTypes={["nav-forward"]} aria-label={home ? undefined : "Meu perfil"} className={`flex min-w-0 items-center gap-3 rounded-full py-1 pr-2 ${home ? "flex-1" : ""}`}>
              <Avatar id={id} version={photo} className={home ? "size-11" : "size-9"} />
              {home && <span className="min-w-0"><span role="heading" aria-level={1} className="block truncate text-lg font-semibold leading-tight">Olá, {name}</span><span className="flex items-center gap-2 text-sm text-[#dbe4ec]"><span className="underline underline-offset-3">Meu perfil</span>{rating && <span className="flex items-center gap-1"><Star aria-hidden className="size-4 fill-brand text-brand" />{rating.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>}</span></span>}
            </Link>
            {!home && <p className="min-w-0 flex-1 truncate text-lg font-semibold">{s.title}</p>}
            <Link href="/conta/ajuda" transitionTypes={["nav-forward"]} aria-label="Ajuda" className={icon}><CircleHelp aria-hidden strokeWidth={1.8} /></Link><NoticeBell unread={unread} />
          </>}
      </div>
    </header>
  );
}
