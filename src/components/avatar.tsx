import { UserRound } from "lucide-react";
import Image from "next/image";

/** Foto do profissional, ou um símbolo quando não há foto. Com nome, a imagem é descrita para leitor de tela. */
export function Avatar({ id, version, name, className }: { id: string; version: number | null; name?: string; className: string }) {
  if (!version) return <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-peach text-brand-dark ${className}`}><UserRound className="size-1/2" strokeWidth={1.6} /></span>;
  return <Image unoptimized src={`/foto/${id}?v=${version}`} alt={name ? `Foto de ${name}` : ""} width={400} height={400} className={`shrink-0 rounded-full object-cover ${className}`} />;
}
