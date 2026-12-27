"use client";
import { useEffect, useState } from "react";
import { saveContact } from "@/lib/panel-actions";
import { ActionForm } from "./action-form";
import { Input, Select } from "./fields";
import { Modal } from "./modal";

export type Contact = { full_name: string; phone: string | null; work_area: string | null; job_title: string | null; email_alerts: boolean; whatsapp_ok: boolean };
const areas = ["Operações", "Logística", "Compras", "Financeiro", "Recursos humanos", "Diretoria", "Outra"], jobs = ["Proprietário ou sócio", "Direção", "Gerência", "Coordenação", "Supervisão", "Analista", "Assistente", "Outro"];
const options = (list: string[]) => list.map((x) => ({ value: x, label: x }));

export function ContactForm({ contact: c, email }: { contact: Contact; email: string }) {
  return (
    <ActionForm action={saveContact} button="Salvar meus dados" tone="btn-main" className="grid gap-4 sm:grid-cols-2">
      <Input name="full_name" label="Nome completo" defaultValue={c.full_name} required minLength={3} maxLength={120} autoComplete="name" />
      <Input name="phone" label="WhatsApp com DDD" defaultValue={c.phone ?? ""} type="tel" inputMode="tel" required maxLength={20} placeholder="(71) 90000-0000" autoComplete="tel-national" />
      <Select name="area" label="Área" empty="Selecione a área" options={options(areas)} defaultValue={c.work_area ?? ""} required />
      <Select name="job" label="Cargo" empty="Selecione o cargo" options={options(jobs)} defaultValue={c.job_title ?? ""} required />
      <div className="sm:col-span-2"><p className="label">E-mail de acesso</p><p className="break-all rounded-xl bg-[#f3f4f5] px-4 py-3">{email}</p></div>
      <fieldset className="sm:col-span-2"><legend className="font-semibold">Por onde podemos falar com você?</legend>
        <p className="mt-1 text-sm text-muted">Os avisos dentro do painel ficam sempre ligados.</p>
        {[["email_alerts", "Avisos por e-mail", c.email_alerts], ["whatsapp", "A equipe da Mlog pode me chamar no WhatsApp", c.whatsapp_ok]].map(([n, label, on]) => (
          <label key={String(n)} className="mt-1 flex min-h-11 items-center gap-3"><input type="checkbox" name={String(n)} value="1" defaultChecked={!!on} className="size-5 shrink-0 accent-brand-dark" />{label}</label>
        ))}
      </fieldset>
    </ActionForm>
  );
}

const KEY = "mlog-contato-depois";
/** Aparece na tela inicial até a pessoa salvar o contato. "Lembrar depois" adia por três dias neste aparelho. */
export function ContactPrompt(props: { contact: Contact; email: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let until = 0;
    try { until = Number(localStorage.getItem(KEY)); } catch { /* navegador sem armazenamento */ }
    const t = setTimeout(() => setOpen(Date.now() > until));
    return () => clearTimeout(t);
  }, []);
  const later = () => { try { localStorage.setItem(KEY, String(Date.now() + 3 * 864e5)); } catch { /* adia só nesta visita */ } setOpen(false); };
  return (
    <Modal open={open} title="Complete seus dados de contato" onClose={later}>
      <p className="mb-6 mt-2 text-muted">Assim avisamos você sobre candidatos, prazos e pagamentos. Você pode mudar isso em Meu perfil.</p>
      <ContactForm {...props} />
      <button type="button" onClick={later} className="mt-2 min-h-11 font-medium text-brand-dark underline underline-offset-4">Lembrar depois</button>
    </Modal>
  );
}
