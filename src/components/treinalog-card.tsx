import { CirclePlay } from "lucide-react";
import Link from "next/link";

export function TreinaLogCard() {
  return <Link href="/conta/treinalog" className="mt-5 flex items-center gap-4 rounded-3xl bg-[linear-gradient(120deg,#ff9a3d,#f47a20)] p-6"><CirclePlay aria-hidden className="size-12 shrink-0 text-[#0c2a46]" strokeWidth={1.6} /><span><span className="block text-xl font-semibold">TreinaLog</span><span className="block">Vídeos de um minuto, com certificado</span></span></Link>;
}
