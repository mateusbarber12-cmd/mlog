import { ActionForm } from "@/components/action-form";
import { Card, Input, Select } from "@/components/fields";
import { day, money, today } from "@/lib/format";
import { cargoOptions } from "@/lib/load-terms";
import { saveAnttRates, setFloorAxles } from "../actions";
import { loadOptions } from "../options";
import { axleList } from "../axles";

type Rate = { id: number; cargo: keyof typeof cargoOptions; axles: number; ccd: number; cc_cents: number; valid_from: string; source: string };
/** Piso mínimo do frete: coeficientes oficiais da ANTT e eixos de cada veículo. */
export default async function Page() {
  const { db } = await loadOptions();
  const [r, v] = await Promise.all([db.from("antt_rates").select("*").order("valid_from", { ascending: false }).order("axles"), db.from("vehicle_types").select("id, name, floor_axles").eq("active", true).order("id")]);
  for (const x of [r, v]) if (x.error) throw x.error;
  const rates = r.data as Rate[], now = today(), live = (c: string) => axleList.map((n) => rates.find((x) => x.cargo === c && x.axles === n && x.valid_from <= now)).filter((x) => !!x);
  const cargos = Object.entries(cargoOptions);
  return (
    <>
      <Card title="Como funciona" intro="Na carga lotação, o valor não pode ficar abaixo do piso da ANTT: distância vezes o CCD, mais o CC. Sem os números oficiais aqui, empresas reais não conseguem publicar lotação. Carga fracionada não passa por esta conta.">
        <p>Pegue os números na tabela A do anexo da portaria em vigor, no site da ANTT, e peça a alguém para conferir. Quando sair uma portaria nova, cadastre de novo com a data dela. O histórico fica guardado.</p>
        <a href="https://calculadorafrete.antt.gov.br" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center underline">Abrir a calculadora oficial da ANTT</a>
      </Card>
      <Card title="Tabela em uso">
        {rates.length === 0 && <p className="font-medium text-red-800">Nenhum número cadastrado. A publicação de lotação está bloqueada para empresas reais.</p>}
        <div className="grid gap-6 md:grid-cols-2">{cargos.map(([k, name]) => { const rows = live(k); return rows.length > 0 && <section key={k}><h3>{name}</h3><p className="text-sm text-muted">{rows[0].source}, desde {day(rows[0].valid_from)}</p>
          <table className="mt-2 w-full text-left"><thead><tr className="border-b border-line text-sm text-muted"><th className="py-2 font-normal">Eixos</th><th className="font-normal">CCD por km</th><th className="font-normal">CC</th></tr></thead><tbody>{rows.map((x) => <tr key={x.id} className="border-b border-line tabular-nums"><td className="py-2">{x.axles}</td><td>{Number(x.ccd).toLocaleString("pt-BR", { minimumFractionDigits: 4 })}</td><td>{money(x.cc_cents)}</td></tr>)}</tbody></table></section>; })}</div>
      </Card>
      <Card title="Cadastrar números oficiais" intro="Deixe em branco os eixos que você não usa. Utilitário, van e Bongo usam 2 eixos.">
        <ActionForm action={saveAnttRates} button="Salvar tabela" className="grid gap-4 sm:grid-cols-3">
          <Select name="cargo" label="Tipo de carga" options={cargos.map(([value, label]) => ({ value, label }))} /><Input name="valid_from" label="Em vigor desde" type="date" required /><Input name="source" label="Portaria" required minLength={5} maxLength={150} hint="Número e ano, como aparece no site da ANTT." />
          {axleList.map((n) => <fieldset key={n} className="grid grid-cols-2 gap-3 rounded-2xl border border-[#dfe2e4] p-4"><legend className="px-1 font-semibold">{n} eixos</legend><Input name={`ccd_${n}`} id={`ccd_${n}`} label="CCD" inputMode="decimal" maxLength={10} /><Input name={`cc_${n}`} id={`cc_${n}`} label="CC (R$)" inputMode="decimal" maxLength={12} /></fieldset>)}
          <label className="flex min-h-11 items-start gap-3 sm:col-span-3"><input type="checkbox" name="sure" value="1" required className="mt-1 size-5 shrink-0 accent-brand-dark" />Conferi os números com o anexo oficial da ANTT.</label>
        </ActionForm>
      </Card>
      <Card title="Eixos de cada veículo" intro="Marque que o piso não se aplica só com a orientação do advogado. Enquanto houver dúvida, deixe 2 eixos para utilitário, van e Bongo.">
        <ul className="grid gap-x-10 md:grid-cols-2">{v.data!.map((x) => <li key={x.id} className="border-b border-line py-4"><ActionForm key={x.floor_axles} action={setFloorAxles} button="Salvar" tone="btn-line" className="grid"><input type="hidden" name="id" value={x.id} /><Select id={`eixos-${x.id}`} name="axles" label={x.name} defaultValue={x.floor_axles} options={[...axleList.map((n) => ({ value: n, label: `${n} eixos` })), { value: 0, label: "Piso não se aplica" }]} /></ActionForm></li>)}</ul>
      </Card>
    </>
  );
}
