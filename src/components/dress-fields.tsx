import { baseDress, dressOptions } from "@/lib/load-terms";
import { Input } from "./fields";

/** O que o profissional precisa vestir ou levar. Aparece na oferta, antes da candidatura. */
export const DressFields = () => (
  <fieldset className="sm:col-span-2 lg:col-span-3"><legend className="label">Vestimenta obrigatória</legend>
    <p className="mb-2 rounded-2xl bg-peach p-4">{baseDress.map((k) => dressOptions[k as keyof typeof dressOptions]).join(" e ").replace("Colete", "colete")}: sempre obrigatórios, em todo serviço.</p>
    <p className="label">Também exigir (opcional)</p>
    <div className="mb-3 flex flex-wrap gap-x-6">{Object.entries(dressOptions).filter(([v]) => !baseDress.includes(v)).map(([v, l]) => <label key={v} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="dress" value={v} className="size-5 accent-brand-dark" />{l}</label>)}</div>
    <Input name="dress_note" label="Outra exigência (opcional)" maxLength={200} hint="Exemplo: camisa sem estampa, crachá na portaria. Quem se candidata vê isto antes." />
  </fieldset>
);
