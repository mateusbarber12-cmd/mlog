import { Eye, HeartHandshake, MapPin, ShieldCheck, Sprout, Target } from "lucide-react";

const values = [
  [HeartHandshake, "Gente em primeiro lugar", "Quem trabalha com a gente é chamado pelo nome, ouvido e tratado com respeito."],
  [Target, "Palavra cumprida", "O que foi combinado é o que orienta o trabalho. Se algo mudar, avisamos antes."],
  [Eye, "Conta clara", "Escopo, valor e responsabilidades por escrito, para ninguém ter surpresa."],
  [ShieldCheck, "Segurança não se negocia", "Cada função com a orientação e a proteção que ela exige. Sem isso, o trabalho não começa."],
  [MapPin, "Presença", "Falamos direto com quem está na operação e resolvemos perto, sem empurrar o problema."],
  [Sprout, "Oportunidade de verdade", "Valorizamos a vontade de trabalhar e abrimos espaço para quem busca um recomeço."],
] as const;

/** Missão, visão e valores. O mesmo texto aparece em Terceirização e em Sobre nós. */
export function Purpose() {
  return (
    <section id="valores" className="wrap band">
      <h2>O que move a Mlog</h2>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="rounded-3xl bg-peach p-7 md:p-10"><h3>Nossa missão</h3><p className="mt-3 text-xl leading-relaxed md:text-2xl md:leading-snug">Cuidar da equipe para a empresa cuidar do negócio, e abrir portas de trabalho digno para quem vive na Bahia.</p></div>
        <div className="rounded-3xl border border-[#e6e6e6] p-7 md:p-10"><h3>Nossa visão</h3><p className="mt-3 text-xl leading-relaxed md:text-2xl md:leading-snug">Ser o primeiro nome que a empresa baiana lembra quando precisa de gente de confiança.</p></div>
      </div>
      <h2 className="mt-16">Nossos valores, na prática</h2>
      <ul className="mt-9 grid gap-9 sm:grid-cols-2 lg:grid-cols-3">
        {values.map(([Icon, name, text]) => (
          <li key={name} className="flex gap-5"><span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-peach text-brand-dark"><Icon strokeWidth={1.6} /></span><div><h3>{name}</h3><p className="mt-1.5 leading-relaxed text-muted">{text}</p></div></li>
        ))}
      </ul>
    </section>
  );
}
