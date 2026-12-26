import type { Metadata } from "next";
import { WhatsappLink } from "@/components/whatsapp";
import { whatsappLabel } from "@/lib/brand";
import { ContactForm } from "./form";

export const metadata: Metadata = { title: "Contato", description: "Fale com a equipe da MLOG sobre contratação ou cadastro de profissionais." };
const kinds: Record<string, string> = { empresa: "company", motorista: "driver", ajudante: "helper", vaga: "candidate", auxiliar: "candidate" };

export default async function Page({ searchParams }: { searchParams: Promise<{ perfil?: string }> }) {
  const { perfil } = await searchParams;
  return (
    <div className="wrap grid gap-10 py-12 md:grid-cols-[1fr_1.4fr] md:py-20">
      <div>
        <h1>Fale com a MLOG</h1>
        <p className="lead">Conte o que você precisa. A equipe responde e orienta sobre o cadastro.</p>
        <p className="mt-8 font-medium">Prefere conversar?</p>
        <WhatsappLink text="Olá! Vim pelo site da Mlog e quero falar com a equipe." className="btn-line mt-3">{whatsappLabel}</WhatsappLink>
      </div>
      <ContactForm key={perfil} initialKind={kinds[perfil ?? ""] ?? "company"} />
    </div>
  );
}
