export const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Bahia", dateStyle: "short", timeStyle: "short" });
export const phone = (d: string) =>
  d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
export const cpf = (d: string) => d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
export const cnpj = (d: string) => d.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");
export const percent = (bp: number) => `${(bp / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
export const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Bahia" });
/** Valor de input datetime-local para o horário da Bahia (UTC-3, sem horário de verão). */
export const bahiaTime = (v: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v) ? `${v}:00-03:00` : null);
export const day = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
/** Data de hoje no fuso da operação, em AAAA-MM-DD. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bahia" }).format(new Date());
const isDate = (v?: string | null) => !!v && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
/** Período da URL. Sem datas válidas, usa os últimos `back` dias ou o mês atual. */
export function period(q: { de?: string | null; ate?: string | null }, back?: number) {
  const to = isDate(q.ate) ? q.ate! : today();
  const from = isDate(q.de) ? q.de! : back === undefined ? `${to.slice(0, 7)}-01` : new Date(Date.parse(to) - back * 864e5).toISOString().slice(0, 10);
  return from <= to ? { from, to } : { from: to, to: from };
}
