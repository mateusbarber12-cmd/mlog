import type { Metadata } from "next";
import { ContactForm } from "./form";

export const metadata: Metadata = { title: "Contato" };
const kinds: Record<string, string> = { empresa: "company", motorista: "driver", ajudante: "helper" };

export default async function Page({ searchParams }: { searchParams: Promise<{ perfil?: string }> }) {
  const { perfil } = await searchParams;
  return (
    <div className="wrap grid gap-10 py-12 md:grid-cols-[1fr_1.4fr] md:py-20">
      <div>
        <h1 className="text-4xl md:text-5xl">Fale com a MLOG</h1>
        <p className="mt-4 text-lg">Conte o que você precisa. A equipe responde e orienta sobre o cadastro.</p>
      </div>
      <ContactForm key={perfil} initialKind={kinds[perfil ?? ""] ?? "company"} />
    </div>
  );
}
