import { Check } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/avatar";
import { loadStart } from "../start";
import { removePhoto } from "./actions";
import { PhotoForm } from "./photo-form";

export default async function Page() {
  const start = await loadStart();
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/conta" className="inline-flex min-h-11 items-center underline underline-offset-4">Voltar ao perfil</Link>
      <h1 className="mt-1">Foto de perfil</h1>
      <p className="mt-2 text-muted">A empresa reconhece você na chegada. Só a Mlog e as empresas em que você se candidatou ou foi escolhido podem ver.</p>
      <section className="mt-5 bg-white p-6">
        <PhotoForm key={start.photo ?? "nova"} current={<Avatar id={start.id} version={start.photo} name="você" className="size-40" />} has={!!start.photo} />
        {start.photo && <div className="flex justify-center"><ActionForm action={removePhoto} button="Apagar foto" tone="btn-line" className="hidden"><input type="hidden" name="id" value={start.id} /></ActionForm></div>}
      </section>
      <ul className="mt-4 grid gap-3 bg-white p-6">{["Seu rosto inteiro, de frente e com boa luz", "Só você na foto", "Sem óculos escuros, boné ou capacete cobrindo o rosto", "Uma foto atual, sem filtro"].map((x) => <li key={x} className="flex gap-3"><Check aria-hidden className="size-5 shrink-0 text-[#0b6455]" />{x}</li>)}</ul>
    </div>
  );
}
