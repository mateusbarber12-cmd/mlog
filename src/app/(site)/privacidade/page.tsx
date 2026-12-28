import type { Metadata } from "next";
import { PrivacyText } from "@/components/privacy-text";

export const metadata: Metadata = { title: "Privacidade" };

export default function Page() {
  return (
    <article className="wrap max-w-3xl py-12 leading-relaxed md:py-20 [&_h2]:mt-10 [&_h2]:text-2xl! [&_p]:mt-3 [&_p]:text-muted">
      <h1 className="text-4xl!">Aviso de privacidade</h1>
      <PrivacyText />
    </article>
  );
}
