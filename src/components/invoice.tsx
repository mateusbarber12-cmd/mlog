import { mlogCompany } from "@/lib/brand";
import { cnpj, dateTime, money } from "@/lib/format";
import { reviewInvoice } from "@/lib/service-actions";
import { ActionForm } from "./action-form";
import { CopyLine } from "./copy-line";
import { Card, Input } from "./fields";
import { InvoiceForm } from "./invoice-form";
import { Badge } from "./registration";
import { Reveal } from "./wallet";

export type Invoice = { id: string; number: string; amount_cents: number; status: string; review_note: string | null; created_at: string };

/** Aprovar ou recusar a nota. Só o financeiro usa. */
export const InvoiceReview = ({ id }: { id: string }) => (
  <div className="mt-3 flex flex-wrap items-start gap-3">
    <ActionForm action={reviewInvoice} button="Aprovar nota" className="hidden"><input type="hidden" name="id" value={id} /><input type="hidden" name="approve" value="true" /></ActionForm>
    <Reveal label="Recusar nota"><ActionForm action={reviewInvoice} button="Confirmar recusa" tone="btn-line" className="grid max-w-md gap-3"><input type="hidden" name="id" value={id} /><input type="hidden" name="approve" value="false" /><Input id={`motivo-${id}`} name="note" label="Motivo (a pessoa vai ver)" required minLength={5} maxLength={400} /></ActionForm></Reveal>
  </div>
);

/** Nota fiscal que o prestador emite para a Mlog. A empresa contratante não vê esta parte. */
export function InvoiceCard({ service, code, cents, freight, list, canSend, finance }: { service: string; code: number; cents: number; freight: boolean; list: Invoice[]; canSend: boolean; finance: boolean }) {
  const [last, ...old] = list, form = canSend && last?.status !== "approved";
  const lines: [string, string, string?][] = [["CNPJ do cliente (tomador)", cnpj(mlogCompany.cnpj), mlogCompany.cnpj], ["Razão social", mlogCompany.name], ["Endereço", mlogCompany.address], ["Valor", money(cents), (cents / 100).toFixed(2).replace(".", ",")], ["Descrição", `Serviço Mlog nº ${code}`]];
  return (
    <Card id="nota" title="Nota fiscal" intro={last ? undefined : canSend ? "Emita para a Mlog e envie aqui. O valor só é liberado com a nota aprovada." : "O prestador ainda não enviou a nota."}>
      {last && <div><p className="flex flex-wrap items-center gap-x-4 gap-y-1"><Badge status={last.status} /><span>Nota {last.number}, {money(last.amount_cents)}</span><a href={`/documentos/${last.id}`} target="_blank" className="inline-flex min-h-11 items-center underline">Abrir nota</a></p>
        <p className="text-sm text-muted">Enviada em {dateTime(last.created_at)}</p>
        {last.status === "rejected" && last.review_note && <p className="mt-1">Motivo: {last.review_note}</p>}
        {finance && last.status === "pending" && <InvoiceReview id={last.id} />}</div>}
      {form && <><h3 className="mt-5 text-lg">Dados para emitir</h3><dl className="mt-2 rounded-2xl bg-soft px-4 py-2">{lines.map(([k, v, c]) => <CopyLine key={k} label={k} value={v} copy={c} />)}</dl>
        <Reveal label="Como emitir, passo a passo"><ol className="list-decimal space-y-1.5 pl-5"><li>Entre no <a className="underline" href="https://www.gov.br/nfse" target="_blank" rel="noopener noreferrer">emissor nacional</a> ou no site da sua prefeitura, com o CNPJ do seu cadastro.</li><li>Escolha emitir a nota e informe a data do serviço.</li><li>Em cliente ou tomador, cole o CNPJ da Mlog.</li><li>Cole a descrição e o valor que estão acima.</li><li>Confira, emita e baixe o PDF.</li><li>Volte aqui e envie o arquivo.</li></ol></Reveal>
        {freight && <p className="mt-3 text-sm text-muted">Carga entre cidades pode exigir outro documento no lugar da nota de serviço. Na dúvida, fale com a Mlog antes de emitir.</p>}
        {last?.status === "pending" ? <Reveal label="Enviar outra nota no lugar"><InvoiceForm service={service} cents={cents} /></Reveal> : <div className="mt-5"><InvoiceForm service={service} cents={cents} /></div>}</>}
      {old.length > 0 && <Reveal label={`Envios anteriores (${old.length})`}><ul className="space-y-1">{old.map((x) => <li key={x.id}><a href={`/documentos/${x.id}`} target="_blank" className="underline">Nota {x.number}</a>: {x.review_note}</li>)}</ul></Reveal>}
    </Card>
  );
}
