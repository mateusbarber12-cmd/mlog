import { createHash } from "node:crypto";
import { toCents } from "./parse";

export type BankLine = { id: string; date: string; cents: number; text: string };
type Result = { lines: BankLine[] } | { error: string };

const validDate = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
function decode(bytes: Uint8Array) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}
function signedCents(raw: string) {
  const t = raw.replace(/[R$\s"]/g, "").replace(/\u2212/g, "-"), negative = /^-|-$|^\(.*\)$|D$/i.test(t);
  const c = toCents(t.replace(/[-+()]|[CD]$/gi, ""));
  return c === null ? null : negative ? -c : c;
}
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function ofx(text: string): Result {
  const account = text.match(/<ACCTID>([^<\r\n]+)/i)?.[1].trim() ?? "", lines: BankLine[] = [];
  for (const block of text.split(/<STMTTRN>/i).slice(1)) {
    const tag = (n: string) => unescape(block.match(new RegExp(`<${n}>([^<\\r\\n]*)`, "i"))?.[1].trim() ?? "");
    const d = tag("DTPOSTED"), date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, cents = signedCents(tag("TRNAMT"));
    if (!validDate(date) || cents === null) return { error: "O arquivo OFX tem uma movimentação sem data ou valor válido. Nada foi importado." };
    lines.push({ id: tag("FITID") && `${account}:${tag("FITID")}`, date, cents, text: [tag("NAME"), tag("MEMO")].filter(Boolean).join(" ") || tag("TRNTYPE") });
  }
  return { lines };
}

/** Separa respeitando aspas. */
function cells(line: string, sep: string) {
  const out = [""]; let quoted = false;
  for (const ch of line) { if (ch === '"') quoted = !quoted; else if (ch === sep && !quoted) out.push(""); else out[out.length - 1] += ch; }
  return out.map((c) => c.trim());
}
function csv(text: string): Result {
  const rows = text.split(/\r?\n/).filter((l) => l.trim());
  for (const [n, row] of rows.slice(0, 30).entries()) {
    const sep = [";", "\t", ","].find((s) => cells(row, s).length >= 3) ?? ";", head = cells(row, sep).map(plain);
    const at = (...names: string[]) => head.findIndex((h) => names.some((x) => h.startsWith(x)));
    const date = at("data"), value = at("valor"), credit = at("credito", "entrada"), debit = at("debito", "saida"), desc = at("descri", "historico", "lancamento", "titulo");
    if (date < 0 || (value < 0 && (credit < 0 || debit < 0))) continue;
    const lines: BankLine[] = [];
    for (const [i, r] of rows.slice(n + 1).entries()) {
      const c = cells(r, sep), m = c[date]?.match(/^(\d\d)\/(\d\d)\/(\d{4})/), iso = m ? `${m[3]}-${m[2]}-${m[1]}` : (c[date] ?? "").slice(0, 10);
      const label = desc >= 0 ? (c[desc] ?? "") : "";
      if (!c[date] || /^saldo/.test(plain(label)) || /^(saldo|total)/.test(plain(c[date]))) continue;
      let cents = value >= 0 ? signedCents(c[value] ?? "") : null;
      if (value < 0) { const inn = c[credit] ? signedCents(c[credit]) : 0, out = c[debit] ? signedCents(c[debit]) : 0; cents = inn === null || out === null ? null : Math.abs(inn) - Math.abs(out); }
      if (!validDate(iso) || cents === null) return { error: `Não entendi a data ou o valor da linha ${n + i + 2} do CSV. Nada foi importado.` };
      lines.push({ id: "", date: iso, cents, text: label });
    }
    return { lines };
  }
  return { error: "Não encontrei as colunas de data e valor no arquivo. Use o OFX do banco ou um CSV com Data, Descrição e Valor." };
}

/** Lê o extrato do banco em OFX ou CSV. Recusa o arquivo inteiro se uma linha não puder ser lida. */
export function parseBankFile(bytes: Uint8Array): Result {
  const text = decode(bytes), r = /<OFX>/i.test(text) ? ofx(text) : csv(text);
  if ("error" in r) return r;
  if (!r.lines.length) return { error: "O arquivo não tem movimentações." };
  // Sem identificador do banco, usa o conteúdo e a ordem entre linhas iguais: o mesmo arquivo não entra duas vezes.
  const seen = new Map<string, number>();
  return { lines: r.lines.map((l) => {
    if (l.id) return l;
    const k = `${l.date}|${l.cents}|${l.text}`, n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return { ...l, id: `sha:${createHash("sha256").update(`${k}|${n}`).digest("hex").slice(0, 32)}` };
  }) };
}
