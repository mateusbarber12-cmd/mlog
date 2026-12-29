import Link from "next/link";
import { ActionForm } from "./action-form";
import QRCode from "qrcode";
import { CopyButton } from "./credit-form";
import { Input } from "./fields";
import { mlogCompany } from "@/lib/brand";
import { day, money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { payTestPix, refreshPix, simulate } from "@/lib/wallet-actions";
import { operationStatus, type Operation, type Wallet } from "@/lib/wallet";
import { FinanceTabs } from "@/app/conta/extrato/tabs";

export const Tag = ({ of: [label, tone] }: { of: [string, string] }) => <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${tone}`}>{label}</span>;
export const Reveal = ({ label, children, open }: { label: string; children: React.ReactNode; open?: boolean }) => <details open={open} className="mt-2"><summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">{label}</summary><div className="mt-1">{children}</div></details>;

export async function loadWallet(companyId: string) {
  const { data, error } = await (await createClient()).rpc("wallet", { p_company: companyId });
  if (error) throw error;
  return data as Wallet;
}
/** Topo de Minha Carteira, igual nas três abas. */
export function WalletHead({ w, action }: { w: Wallet; action?: React.ReactNode }) {
  const more: [string, number, string][] = [["Total depositado", w.deposited, "Depósitos confirmados"], ["Em pagamento", w.paying, "Confirmado, a caminho do profissional"], ["Total utilizado", w.used, "Serviços pagos, com a taxa"], ["Em reembolso", w.refunding, "Pedido e ainda não pago"], ["Total reembolsado", w.refunded, "Devolvido à sua conta"]];
  return (
    <>
      <h1>Minha Carteira</h1>
      <FinanceTabs />
      <section aria-label="Saldo" className="mt-5 rounded-3xl bg-[#0c2a46]! p-6 max-lg:p-5 text-white sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <dl className="flex flex-wrap gap-x-12 gap-y-5"><div><dt>Saldo disponível</dt><dd className="mt-1 text-4xl font-semibold tabular-nums">{money(w.available)}</dd></div><div><dt>Reservado em serviços</dt><dd className="mt-1 text-2xl font-semibold tabular-nums sm:mt-2.5">{money(w.reserved)}</dd></div></dl>
          <div className="flex flex-wrap gap-3 max-sm:w-full max-sm:*:flex-1 max-sm:*:px-3! max-sm:*:text-sm max-sm:[&>button>svg]:hidden">{action ?? <Link href="/conta/extrato/saldo?adicionar=1" className="btn-main">Adicionar saldo</Link>}<Link href="/conta/extrato/reembolsos" className="btn rounded-full border border-white/50 px-6 font-medium hover:bg-white/10">Solicitar reembolso</Link></div>
        </div>
      </section>
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">{more.map(([k, v, note]) => <div key={k} className="rounded-2xl bg-white p-4"><dt className="text-sm">{k}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{money(v)}</dd><dd className="mt-1 text-sm text-muted">{note}</dd></div>)}</dl>
    </>
  );
}
export const Blocked = ({ staff }: { staff?: boolean }) => <div role="note" className="mt-4 rounded-2xl border border-[#f3c9a6] bg-peach p-5"><p className="font-semibold">Depósitos e pagamentos reais ainda não estão liberados</p><p className="mt-1">{staff ? "Falta ligar o parceiro financeiro que guarda e movimenta o dinheiro. Até lá, só contas de teste funcionam, no simulador. A configuração fica em Parceiro." : "A Mlog está preparando o parceiro financeiro que vai guardar e movimentar o seu saldo. Não faça nenhum depósito por enquanto. Avisaremos aqui quando abrir."}</p></div>;

const send = (id: string, outcome: string) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="outcome" value={outcome} /></>;
/** Botões do simulador. Só aparecem em operações de contas de teste. */
export function Simulator({ op, staff }: { op: Pick<Operation, "id" | "code" | "status" | "environment" | "provider"> & { kind?: string }; staff?: boolean }) {
  if (op.environment !== "simulation" || op.provider !== "simulador" || (op.status !== "processing" && !(staff && op.status === "succeeded" && op.kind !== "deposit"))) return null;
  return (
    <div className="mt-4 rounded-2xl border-2 border-dashed border-[#0c2a46]/40 p-4">
      <p className="font-semibold">Simulador <span className="font-normal text-muted">(operação nº {op.code}, sem dinheiro real)</span></p>
      <div className="mt-1 flex flex-wrap gap-x-4">
        {op.status === "processing" && <ActionForm action={simulate} button={op.kind === "deposit" ? "Simular depósito recebido" : "Simular pagamento concluído"} className="hidden">{send(op.id, "succeeded")}</ActionForm>}
        {staff && op.status === "processing" && <ActionForm action={simulate} button="Simular recusa" tone="btn-line" className="hidden">{send(op.id, "failed")}</ActionForm>}
        {staff && op.status === "succeeded" && <ActionForm action={simulate} button="Simular devolução do banco" tone="btn-line" className="hidden">{send(op.id, "returned")}</ActionForm>}
      </div>
      {staff && op.status === "processing" && <Reveal label="Simular valor diferente do pedido"><ActionForm action={simulate} button="Enviar aviso com este valor" tone="btn-line" className="max-w-xs">{send(op.id, "succeeded")}<Input id={`dif-${op.id}`} name="amount" label="Valor do aviso (R$)" inputMode="decimal" required /></ActionForm></Reveal>}
    </div>
  );
}
/** Pix do depósito pelo Asaas, de teste ou real. */
export async function PixCharge({ op }: { op: Pick<Operation, "id" | "provider" | "status" | "pix_code"> }) {
  const test = op.provider === "asaas-teste";
  if ((!test && op.provider !== "asaas") || (op.status !== "pending" && op.status !== "processing")) return null;
  if (!op.pix_code) return <div role="status" className="mt-4 rounded-2xl bg-[#eef4f9] p-5">Preparando o Pix. Leva até dois minutos.<ActionForm action={refreshPix} button="Atualizar" tone="btn-line" className="hidden">{null}</ActionForm></div>;
  const qr = await QRCode.toDataURL(op.pix_code, { margin: 1, width: 360 });
  return (
    <div className={`mt-4 rounded-2xl bg-[#eef4f9] p-5 ${test ? "border-2 border-dashed border-[#0c2a46]/40" : ""}`}>
      <p className="font-semibold">{test ? <>Pix de teste do Asaas <span className="font-normal text-muted">(não pague com o seu banco)</span></> : "Pague pelo aplicativo do seu banco"}</p>
      <div className="mt-4 flex flex-wrap items-center gap-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagem gerada na hora, dentro da página */}
        <img src={qr} alt={test ? "QR Code do Pix de teste" : "QR Code do Pix"} width={168} height={168} className="rounded-xl bg-white" />
        <div className="min-w-0 flex-1 basis-60"><p className="text-sm text-muted">Pix copia e cola</p><p className="mt-1 line-clamp-3 break-all select-all">{op.pix_code}</p><div className="mt-3"><CopyButton text={op.pix_code} label="Copiar Pix" /></div></div>
      </div>
      {test ? <ActionForm action={payTestPix} button="Pagar com dinheiro de teste" className="hidden"><input type="hidden" name="id" value={op.id} /></ActionForm>
        : <><p className="mt-4 text-sm text-muted">Antes de pagar, confira se o recebedor é {mlogCompany.name}. O saldo entra sozinho depois do pagamento.</p><ActionForm action={refreshPix} button="Já paguei, conferir" tone="btn-line" className="hidden">{null}</ActionForm></>}
    </div>
  );
}
/** Boleto do depósito: linha digitável e PDF do Asaas. */
export function SlipCharge({ op, due }: { op: Pick<Operation, "id" | "provider" | "status" | "slip_code" | "slip_url">; due: string }) {
  const test = op.provider === "asaas-teste";
  if (op.status !== "pending" && op.status !== "processing") return null;
  if (!op.slip_code || !op.slip_url) return <div role="status" className="mt-4 rounded-2xl bg-[#eef4f9] p-5">Preparando o boleto. Leva até dois minutos.<ActionForm action={refreshPix} button="Atualizar" tone="btn-line" className="hidden">{null}</ActionForm></div>;
  return (
    <div className={`mt-4 rounded-2xl bg-[#eef4f9] p-5 ${test ? "border-2 border-dashed border-[#0c2a46]/40" : ""}`}>
      <p className="font-semibold">{test ? <>Boleto de teste do Asaas <span className="font-normal text-muted">(não pague com o seu banco)</span></> : `Pague até ${day(due)}`}</p>
      <p className="mt-3 text-sm text-muted">Linha digitável</p><p className="mt-1 break-all select-all tabular-nums">{op.slip_code}</p>
      <div className="mt-4 flex flex-wrap gap-3"><CopyButton text={op.slip_code} label="Copiar linha digitável" /><a href={op.slip_url} target="_blank" rel="noopener noreferrer" className="btn-line">Abrir boleto (PDF)</a></div>
      <p className="mt-4 text-sm text-muted">{!test && `Antes de pagar, confira se o recebedor é ${mlogCompany.name}. `}O boleto não cai na hora: o saldo costuma entrar até um dia útil depois do pagamento.</p>
      {test ? <ActionForm action={payTestPix} button="Pagar com dinheiro de teste" className="hidden"><input type="hidden" name="id" value={op.id} /></ActionForm> : <ActionForm action={refreshPix} button="Já paguei, conferir" tone="btn-line" className="hidden">{null}</ActionForm>}
    </div>
  );
}
export const OperationTag = ({ status }: { status: Operation["status"] }) => <Tag of={operationStatus[status]} />;
