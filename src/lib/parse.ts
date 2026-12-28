import { z } from "zod";

/** "1.234,56", "500" ou "500.5" em centavos. Retorna null se não for um valor válido. */
export function toCents(text: string): number | null {
  const t = text.replace(/[R$\s]/g, "");
  if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(t) || /^\d+(,\d{1,2})?$/.test(t)) return Math.round(Number(t.replaceAll(".", "").replace(",", ".")) * 100);
  return /^\d+\.\d{1,2}$/.test(t) ? Math.round(Number(t) * 100) : null;
}

export const moneyField = (message: string) => z.string().transform((v, ctx) => {
  const c = toCents(v);
  if (c === null || c > 1e11) { ctx.addIssue({ code: "custom", message }); return z.NEVER; }
  return c;
});
export const optionalMoney = (message: string) => z.string().transform((v, ctx) => {
  if (!v.trim()) return null;
  const c = toCents(v);
  if (c === null || c > 1e11) { ctx.addIssue({ code: "custom", message }); return z.NEVER; }
  return c;
});
/** "10" ou "12,5" em centésimos de por cento (1000 = 10%). */
export const percentField = z.string().transform((v, ctx) => {
  const n = /^\d{1,3}([.,]\d{1,2})?$/.test(v.trim()) ? Math.round(Number(v.trim().replace(",", ".")) * 100) : NaN;
  if (!(n >= 0 && n <= 10000)) { ctx.addIssue({ code: "custom", message: "Informe um percentual de 0 a 100." }); return z.NEVER; }
  return n;
});
export const optionalId = z.string().transform((v) => v || null);
export const wholeNumber = (min: number, max: number, label: string) =>
  z.string().refine((v) => /^\d+$/.test(v.trim()) && +v >= min && +v <= max, `${label}: use um número de ${min} a ${max}.`).transform(Number);

export type FormState = { error?: string; ok?: string; quote?: Quote };
/** Piso da ANTT de cada carga da simulação. */
export type Floor = { cents: number | null; below: boolean };
export type Quote = { contracted_cents: number; fee_cents: number; total_cents: number; monthly_units: number; minimum_cents: number | null; below_minimum: boolean; fee_rule: { percent_bp: number } | null; floors?: Floor[] };
export const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Confira os campos.";
