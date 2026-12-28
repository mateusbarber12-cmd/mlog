import { cnpj, money } from "@/lib/format";
import { CopyLine } from "./copy-line";
import { InvoiceForm } from "./invoice-form";

export type ClientInvoice = { id: string; number: string; amount_cents: number; replaced_at: string | null; created_at: string; transaction_id: string; company_id: string };
export type Deposit = { id: string; created_at: string; amount_cents: number; description: string; company_id: string; legal_name: string; cnpj: string; email: string | null; street: string | null; street_number: string | null; address_extra: string | null; district: string | null; city: string | null; state: string | null; postal_code: string | null; is_test: boolean };

/** Dados para a Mlog emitir a nota do depósito e o envio do arquivo. Só o financeiro usa. */
export function IssueInvoice({ deposit: d }: { deposit: Deposit }) {
  const address = [d.street, d.street_number, d.address_extra, d.district, d.city && `${d.city}/${d.state}`, d.postal_code && `CEP ${d.postal_code}`].filter(Boolean).join(", ");
  return (
    <>
      {d.is_test && <p className="mt-3 rounded-2xl bg-peach p-4">Depósito de teste: não emita nota de verdade.</p>}
      <dl className="mt-3 rounded-2xl bg-soft px-4 py-2">
        <CopyLine label="CNPJ da empresa" value={cnpj(d.cnpj)} copy={d.cnpj} /><CopyLine label="Razão social" value={d.legal_name} />{address && <CopyLine label="Endereço" value={address} />}{d.email && <CopyLine label="E-mail" value={d.email} />}
        <CopyLine label="Valor" value={money(d.amount_cents)} copy={(d.amount_cents / 100).toFixed(2).replace(".", ",")} />
      </dl>
      <div className="mt-5"><InvoiceForm id={d.id} deposit={{ company: d.company_id }} /></div>
    </>
  );
}
