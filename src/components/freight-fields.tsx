"use client";
import { useState } from "react";
import { cargoOptions, loadKinds } from "@/lib/load-terms";
import { Input, Select } from "./fields";

const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
/** Tipo de carga, vale-pedágio e seguro. O banco confere o piso mínimo com estes dados. */
export function FreightFields({ kind, onKind }: { kind: string; onKind: (v: string) => void }) {
  const [toll, setToll] = useState(""), [by, setBy] = useState("");
  return (
    <>
      <div><label className="label" htmlFor="load_kind">Como a carga ocupa o veículo</label><select id="load_kind" name="load_kind" required className="field" value={kind} onChange={(e) => onKind(e.target.value)}><option value="">Escolha</option>{options(loadKinds).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <p className="mt-1 text-sm text-muted">{kind === "partial" ? "O veículo leva junto cargas de outras empresas." : "Lotação: o veículo inteiro é contratado para a sua empresa, mesmo com várias paradas."}</p></div>
      <Select name="cargo" label="Tipo de carga" empty="Escolha" required options={options(cargoOptions)} />
      <p className="self-center rounded-2xl bg-peach p-4 text-sm">Na lotação, o sistema confere o piso mínimo da ANTT. Produto perigoso ou líquido a granel: fale com a Mlog antes.</p>
      <div><label className="label" htmlFor="toll">Há pedágio no trajeto?</label><select id="toll" name="toll" required className="field" value={toll} onChange={(e) => setToll(e.target.value)}><option value="">Escolha</option><option value="none">Não há</option><option value="company">Sim, a empresa fornece o vale</option></select><p className="mt-1 text-sm text-muted">O vale-pedágio é pago à parte e não entra no valor do frete.</p></div>
      {toll === "company" && <Input name="toll_value" label="Vale-pedágio de cada carga (R$)" inputMode="decimal" required maxLength={20} />}
      <div><label className="label" htmlFor="insurance_by">Quem contratou o seguro da carga</label><select id="insurance_by" name="insurance_by" required className="field" value={by} onChange={(e) => setBy(e.target.value)}><option value="">Escolha</option><option value="company">Minha empresa</option><option value="driver">O motorista</option></select><p className="mt-1 text-sm text-muted">Na dúvida, confirme com o seu corretor. O seguro não é descontado do frete.</p></div>
      {by === "company" && <><Input name="insurer" label="Seguradora" required minLength={2} maxLength={100} /><Input name="policy" label="Número da apólice" required minLength={3} maxLength={60} /></>}
    </>
  );
}
