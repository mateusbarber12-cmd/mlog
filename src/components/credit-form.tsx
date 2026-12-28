"use client";
import { Plus } from "lucide-react";
import { useActionState, useEffect, startTransition, useState } from "react";
import { requestCredit } from "@/lib/panel-actions";
import { day, money } from "@/lib/format";
import { toCents, type FormState } from "@/lib/parse";
import { Input } from "./fields";
import { Modal } from "./modal";

/** Pedido de crédito com resumo. Com o Asaas ligado (`pix`), a cobrança aparece na hora; sem ele, a equipe responde com os dados. */
export function AddCredit({ min, max, initial, start, test, pix }: { test?: boolean; pix?: boolean; min: string; max: string; initial: string; start?: boolean }) {
  const [open, setOpen] = useState(false), [amount, setAmount] = useState(""), [due, setDue] = useState(initial);
  const [state, run, pending] = useActionState(async (s: FormState, f: FormData) => {
    const r = await requestCredit(s, f);
    if (r.ok) { setOpen(false); setAmount(""); }
    return r;
  }, {});
  useEffect(() => { if (!start) return; const t = setTimeout(() => setOpen(true)); return () => clearTimeout(t); }, [start]);
  const cents = toCents(amount) ?? 0, rows = [["Valor do depósito", money(cents)], ["Forma de pagamento", pix ? "Pix" : "Pix ou transferência"], ["Data prevista", due ? day(due) : "Escolha a data"]];
  return (
    <>
      <button type="button" className="btn-main" onClick={() => setOpen(true)}><Plus aria-hidden className="size-5" />Adicionar saldo</button>
      <p role="status" className="sr-only">{state.ok}</p>
      <Modal open={open} title="Adicionar saldo" onClose={() => setOpen(false)} wide>
        <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }} className="mt-5 grid gap-8 md:grid-cols-2">
          <div className="space-y-5">
            <Input name="amount" label="Valor do depósito (R$)" inputMode="decimal" placeholder="3.000,00" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Input name="due_on" label="Quando você pretende pagar" type="date" min={min} max={max} required value={due} onChange={(e) => setDue(e.target.value)} hint="Até 30 dias a partir de hoje." />
          </div>
          <div className="rounded-3xl bg-[#eef4f9] p-6">
            <h3>Resumo do pedido</h3>
            <dl className="mt-3">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}
              <div className="mt-2 flex justify-between gap-4 border-t border-[#c9d5e0] pt-4 text-lg font-semibold"><dt>Total em saldo</dt><dd>{money(cents)}</dd></div></dl>
            <p className="mt-4 text-sm text-muted">{test ? "Conta de teste: o depósito é simulado, sem dinheiro real." : pix ? "O QR Code e o Pix copia e cola aparecem em seguida. O saldo entra sozinho depois do pagamento." : "Os dados de pagamento aparecem nesta página. O saldo entra depois que o parceiro financeiro confirma o depósito."}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 md:col-span-2">
            {!pending && state.error && <p role="alert" className="mr-auto font-medium text-red-800">{state.error}</p>}
            <button type="button" className="min-h-12 px-4 font-medium text-brand-dark" onClick={() => setOpen(false)}>Cancelar</button>
            <button className="btn-main disabled:opacity-60" disabled={pending}>{pending ? "Aguarde…" : test ? "Criar depósito de teste" : pix ? "Gerar Pix" : "Pedir dados de pagamento"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function CopyButton({ text, label = "Copiar dados" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn-line" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); } catch { setDone(false); } }}>{done ? "Copiado" : label}</button>;
}
