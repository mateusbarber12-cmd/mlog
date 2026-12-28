import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Card, Input, Select } from "@/components/fields";
import { OperationTag, Reveal, Simulator } from "@/components/wallet";
import { requireStaff } from "@/lib/auth";
import { dateTime, money } from "@/lib/format";
import { LIVE, ready } from "@/lib/partner/asaas";
import { createClient } from "@/lib/supabase/server";
import { activateLive, checkBalance, checkWithPartner, retryOperation, reviewEvent, saveLiveLimits, savePartner, savePilotLimits, setPilotCompany, setTestPartner, startPilot } from "@/lib/wallet-actions";
import { eventErrors, operationKind, type Operation } from "@/lib/wallet";

type Issue = { type: "event" | "failed" | "stale" | "dispute" | "balance"; id: string; at: string; error: string | null; amount_cents: number | null; outcome: string | null; kind: Operation["kind"] | null; code: number | null; expected: number | null; service_id: string | null; who: string | null; acceptable: boolean };
type Op = Operation & { companies: { legal_name: string; trade_name: string | null } | null; professionals: { full_name: string } | null; partner_attempts: { outcome: string; detail: string | null; created_at: string }[] };
const attempts: Record<string, string> = { requested: "Pedido", succeeded: "Confirmada", failed: "Falhou", returned: "Devolvida pelo banco" };
const titles: Record<Issue["type"], string> = { event: "Aviso não aplicado", failed: "Operação com falha", stale: "Sem resposta há mais de 24 horas", dispute: "Serviço em contestação", balance: "Saldo diferente do parceiro" };

export default async function Page({ searchParams }: { searchParams: Promise<{ teste?: string }> }) {
  const { roles } = await requireStaff("admin", "finance"), test = (await searchParams).teste === "1", env = test ? "simulation" : "live", db = await createClient();
  const [settings, issues, ops, checks, totals, terms, chosen, real] = await Promise.all([db.from("payment_settings").select("partner_name, manual_enabled, provider, test_provider, live_paused, live_max_deposit_cents, live_carrier, live_since, pilot, pilot_total_cents").single(), db.rpc("list_divergences", { p_simulated: test }),
    db.from("partner_operations").select("*, companies(legal_name, trade_name), professionals(full_name), partner_attempts(outcome, detail, created_at)").eq("environment", env).order("created_at", { ascending: false }).order("id", { referencedTable: "partner_attempts" }).limit(50),
    db.from("balance_checks").select("*").eq("environment", env).order("id", { ascending: false }).limit(10), db.rpc("wallet_totals", { p_simulated: test }), db.from("contract_versions").select("audience").not("published_at", "is", null),
    db.from("pilot_companies").select("company_id, companies(legal_name, trade_name)").order("created_at"), db.from("companies").select("id, legal_name, trade_name").eq("status", "approved").eq("is_test", false).order("legal_name").limit(500)]);
  for (const x of [settings, issues, ops, checks, totals, terms, chosen, real]) if (x.error) throw x.error;
  const s = settings.data!, inside = (totals.data as { partner: number }).partner;
  const has = (a: string) => terms.data!.some((t) => t.audience === a);
  const steps: [boolean, string][] = [[ready(LIVE), "Chave da conta real do Asaas guardada na Vercel"], [has("company"), "Contrato da empresa publicado"], [has("professional"), "Contrato do motorista e ajudante publicado"]];
  type Name = { legal_name: string; trade_name: string | null };
  const nameOf = (c: Name) => c.trade_name || c.legal_name, reais = (v: number) => (v / 100).toFixed(2).replace(".", ","), pilots = chosen.data as unknown as { company_id: string; companies: Name }[];
  const free = real.data!.filter((c) => !pilots.some((p) => p.company_id === c.id)).map((c) => ({ value: c.id, label: nameOf(c) }));
  const limits = <><Input name="max" label="Maior valor por depósito (R$)" inputMode="decimal" required defaultValue={reais(s.live_max_deposit_cents)} /><Input name="total" label="Total de depósitos no piloto (R$)" inputMode="decimal" required defaultValue={reais(s.pilot_total_cents)} />
    <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="carrier" defaultChecked={s.live_carrier} className="size-5 accent-brand-dark" />Incluir carga com veículo do motorista</label></>;
  return (
    <>
      <h1 className="text-3xl">Parceiro financeiro</h1>
      <p className="mt-2 max-w-3xl text-lg">O dinheiro passa por uma instituição de pagamento autorizada. A plataforma registra e confere cada valor.</p>
      <nav aria-label="Ambiente" className="mt-4 flex gap-1">{[["", "Contas reais"], ["1", "Contas de teste"]].map(([v, l]) => <Link key={v} href={v ? "?teste=1" : "/admin/financeiro/parceiro"} aria-current={(v === "1") === test ? "page" : undefined} className="flex min-h-11 items-center rounded-md px-4 font-medium aria-[current=page]:bg-[#0c2a46] aria-[current=page]:text-white">{l}</Link>)}</nav>
      {test && <p className="mt-4 bg-[#0c2a46] p-4 text-white">Ambiente de teste: nenhuma operação daqui movimenta dinheiro real.</p>}

      {!test && <Card title="Situação" intro={s.provider ? `${s.pilot ? "PILOTO: só as empresas escolhidas depositam. " : ""}Dinheiro real ligado pelo ${s.partner_name}${s.live_since ? ` desde ${dateTime(s.live_since)}` : ""}.${s.live_paused ? " PAUSADO: nenhum depósito novo e nenhum pagamento sai." : ""}` : s.manual_enabled ? `Sem integração. A equipe registra o que o parceiro ${s.partner_name} confirma.` : "Nenhum parceiro ligado. Depósitos, pagamentos e reembolsos reais estão bloqueados."}>
        {roles.includes("admin") && !s.provider && <Reveal label="Configurar registro manual"><p className="max-w-3xl">Ligue só depois de contratar uma instituição autorizada e de o advogado validar o modelo. A equipe passa a registrar o que o parceiro já confirmou. Não use para dinheiro em conta comum da Mlog.</p>
          <ActionForm key={JSON.stringify(s)} action={savePartner} button="Salvar configuração" className="mt-4 grid max-w-md gap-4"><Input name="partner" label="Nome do parceiro contratado" maxLength={80} defaultValue={s.partner_name ?? ""} /><label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="manual" defaultChecked={s.manual_enabled} className="size-5 accent-brand-dark" />Permitir registro manual com este parceiro</label></ActionForm></Reveal>}
      </Card>}

      {!test && roles.includes("admin") && (s.pilot || !s.provider) && (
        <Card title="Piloto com dinheiro real" intro={s.pilot ? "As outras empresas continuam bloqueadas. Retirar uma empresa impede depósitos e publicações novas, mas o que já entrou continua sendo pago." : "Comece com uma empresa combinada e poucos profissionais, sem abrir para os outros clientes."}>
          {s.pilot ? <>
            <ul className="divide-y divide-line">{pilots.map((x) => <li key={x.company_id} className="flex flex-wrap items-center justify-between gap-3 py-2"><strong>{nameOf(x.companies)}</strong><ActionForm action={setPilotCompany} button="Retirar" tone="btn-line" className="hidden"><input type="hidden" name="company" value={x.company_id} /><input type="hidden" name="on" value="false" /></ActionForm></li>)}</ul>
            {pilots.length === 0 && <p className="text-muted">Nenhuma empresa no piloto.</p>}
            {free.length > 0 && <Reveal label="Incluir empresa"><ActionForm action={setPilotCompany} button="Incluir no piloto" className="mt-3 grid max-w-md gap-4"><input type="hidden" name="on" value="true" /><Select name="company" label="Empresa" options={free} /></ActionForm></Reveal>}
            <ActionForm key={JSON.stringify(s)} action={savePilotLimits} button="Salvar limites" className="mt-6 grid max-w-md gap-4">{limits}
              <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="paused" defaultChecked={s.live_paused} className="size-5 accent-brand-dark" />Pausar depósitos e pagamentos</label></ActionForm>
          </> : !ready(LIVE) ? <p>Falta guardar a chave da conta real do Asaas na Vercel.</p> : free.length === 0 ? <p>Falta uma empresa real aprovada. Contas de teste não entram no piloto.</p> : <>
            {!(has("company") && has("professional")) && <p className="mb-4 max-w-3xl rounded-2xl bg-peach p-4">Ainda não há contratos publicados. Sem eles, nenhuma das partes aceita as regras da Mlog no aplicativo.</p>}
            <ActionForm action={startPilot} button="Ligar piloto" className="grid max-w-2xl gap-4"><Select name="company" label="Empresa do piloto" options={free} />{limits}
              <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="ack" required className="size-5 shrink-0 accent-brand-dark" />A Mlog assume este piloto. As respostas do Asaas, do advogado e do contador ainda podem estar pendentes, e as partes sabem que é um piloto.</label></ActionForm>
          </>}
        </Card>)}
      {!test && roles.includes("admin") && (s.provider && !s.pilot ? (
        <Card title="Limites e pausa" intro="Comece com um valor pequeno e aumente depois de conferir o primeiro pagamento completo.">
          <ActionForm key={JSON.stringify(s)} action={saveLiveLimits} button="Salvar limites" className="grid max-w-md gap-4"><Input name="max" label="Maior valor por depósito (R$)" inputMode="decimal" required defaultValue={(s.live_max_deposit_cents / 100).toFixed(2).replace(".", ",")} />
            <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="paused" defaultChecked={s.live_paused} className="size-5 accent-brand-dark" />Pausar depósitos e pagamentos</label>
            <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="carrier" defaultChecked={s.live_carrier} className="size-5 accent-brand-dark" />Liberar carga com veículo do agregado</label></ActionForm>
        </Card>
      ) : (
        <Card title="Ligar dinheiro real" intro="Depois de ligar, empresas reais depositam por Pix ou boleto e os profissionais recebem de verdade.">
          <ul className="mb-4 grid gap-2">{steps.map(([ok, label]) => <li key={label} className="flex items-start gap-3"><span className={`mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ${ok ? "bg-green-100 text-green-950" : "bg-amber-100 text-amber-950"}`}>{ok ? "Pronto" : "Falta"}</span>{label}</li>)}</ul>
          {steps.every(([ok]) => ok) ? <ActionForm action={activateLive} button="Ligar dinheiro real" className="grid max-w-2xl gap-2">{[["partner_ok", "O Asaas confirmou que aceita receber antes e pagar prestadores depois"], ["lawyer_ok", "O advogado validou os contratos e a guarda do dinheiro"], ["accountant_ok", "O contador validou a nota no depósito e o imposto"]].map(([k, l]) => <label key={k} className="flex min-h-12 items-center gap-3"><input type="checkbox" name={k} required className="size-5 shrink-0 accent-brand-dark" />{l}</label>)}</ActionForm> : <p>O botão aparece aqui quando tudo estiver pronto.</p>}
        </Card>
      ))}
      {test && <Card title="Asaas de teste" intro={s.test_provider ? "Ligado. Novos depósitos e pagamentos das contas de teste passam pelo ambiente de teste do Asaas." : "Desligado. As contas de teste usam o simulador da própria plataforma."}>
        {roles.includes("admin") && <ActionForm key={String(s.test_provider)} action={setTestPartner} button={s.test_provider ? "Voltar para o simulador" : "Ligar Asaas de teste"} tone={s.test_provider ? "btn-line" : undefined} className="hidden"><input type="hidden" name="on" value={String(!s.test_provider)} /></ActionForm>}
      </Card>}

      <Card title="Divergências">{(issues.data as Issue[]).length === 0 ? <p className="text-muted">Nada para resolver.</p> : <ul className="divide-y divide-line">{(issues.data as Issue[]).map((i) => (
        <li key={i.type + i.id} className="py-4"><p className="font-semibold">{titles[i.type]}{i.who && `: ${i.who}`}</p>
          <p className="break-words">{[i.type === "dispute" ? `Serviço nº ${i.code}` : i.kind && `${operationKind[i.kind]} nº ${i.code}`, i.error && (eventErrors[i.error] ?? i.error), i.amount_cents !== null && (i.type === "balance" ? `diferença de ${money(i.amount_cents)}` : money(i.amount_cents)), i.type === "event" && i.expected !== null && i.expected !== i.amount_cents && `esperado ${money(i.expected)}`].filter(Boolean).join(". ")}</p>
          <p className="text-sm text-muted">{dateTime(i.at)}{i.service_id && <>. <Link className="underline" href={`/admin/servicos/${i.service_id}`}>Abrir serviço</Link></>}</p>
          {i.type === "event" && <Reveal label="Resolver aviso">{[...(i.acceptable ? [["true", "Aplicar com o valor recebido"]] : []), ["false", "Encerrar sem lançamento"]].map(([v, l]) => <ActionForm key={v} action={reviewEvent} button={l} tone="btn-line" className="mt-3 max-w-md"><input type="hidden" name="id" value={i.id} /><input type="hidden" name="accept" value={v} /><Input id={`n-${v}-${i.id}`} name="note" label="O que foi conferido" required minLength={5} maxLength={500} /></ActionForm>)}</Reveal>}
          {i.type === "failed" && <ActionForm action={retryOperation} button="Tentar de novo" tone="btn-line" className="hidden"><input type="hidden" name="id" value={i.id} /></ActionForm>}
        </li>))}</ul>}</Card>

      <Card title="Conferir saldo" intro={`Pelo histórico da plataforma, o parceiro deve ter ${money(inside)}. Informe o saldo que aparece no extrato dele.`}>
        <ActionForm action={checkBalance} button="Comparar" className="grid max-w-2xl gap-4 sm:grid-cols-2"><input type="hidden" name="simulated" value={String(test)} /><Input name="amount" label="Saldo no parceiro (R$)" inputMode="decimal" required /><Input name="note" label="Explicação, se houver diferença" maxLength={500} /></ActionForm>
        {(test ? s.test_provider : s.provider) && <ActionForm action={checkWithPartner} button="Ler saldo no Asaas" tone="btn-line" className="hidden"><input type="hidden" name="simulated" value={String(test)} /></ActionForm>}
        {checks.data!.length > 0 && <ul className="mt-5 divide-y divide-line">{checks.data!.map((c) => <li key={c.id} className="py-3">{dateTime(c.created_at)}: parceiro {money(c.partner_cents)}, plataforma {money(c.internal_cents)}. <strong>{c.difference_cents ? `Diferença de ${money(c.difference_cents)}` : "Saldos iguais"}</strong>{c.note && <span className="block text-muted">{c.note}</span>}</li>)}</ul>}
      </Card>

      <Card title="Operações" intro="Últimas 50. O número de cada operação vai para o parceiro e impede pagamento em dobro.">{ops.data!.length === 0 ? <p className="text-muted">Nenhuma operação ainda.</p> : <ul className="divide-y divide-line">{(ops.data as unknown as Op[]).map((o) => (
        <li key={o.id} className="py-4"><div className="flex flex-wrap items-start justify-between gap-3"><p><strong>{operationKind[o.kind]} nº {o.code}: {money(o.amount_cents)}</strong><span className="block text-muted">{o.professionals?.full_name ?? o.companies?.trade_name ?? o.companies?.legal_name}, {dateTime(o.created_at)}</span></p><OperationTag status={o.status} /></div>
          {o.last_error && <p className="mt-1">{o.last_error}</p>}<Simulator op={o} staff />
          <Reveal label={o.partner_attempts.length === 1 ? "1 registro" : `${o.partner_attempts.length} registros`}><ol className="grid gap-1">{o.partner_attempts.map((a, n) => <li key={n}>{attempts[a.outcome] ?? a.outcome}, {dateTime(a.created_at)}{a.detail && `. ${a.detail}`}</li>)}</ol></Reveal></li>))}</ul>}</Card>
    </>
  );
}
