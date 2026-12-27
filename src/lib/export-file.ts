import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import writeExcelFile, { type Row } from "write-excel-file/node";
import { dateTime, money } from "./format";

/** Uma tabela para exportar. Colunas "money" recebem centavos. */
export type Column = { title: string; type?: "money" | "number"; width?: number; /** Fica fora do PDF, onde o espaço é menor. */ excelOnly?: boolean };
export type Table = { title: string; columns: Column[]; rows: (string | number | null)[][] };
export type Doc = { title: string; subtitle: string; tables: Table[] };

export async function toExcel(doc: Doc): Promise<Buffer> {
  const names = new Set<string>();
  return writeExcelFile(doc.tables.map((t) => {
    let name = t.title.replace(/[\\/?*[\]:]/g, " ").slice(0, 31);
    while (names.has(name)) name = `${name.slice(0, 28)} 2`;
    names.add(name);
    const data: Row[] = [
      [{ value: `MLOG: ${doc.title}`, fontWeight: "bold", fontSize: 14 }], [{ value: doc.subtitle }], [],
      t.columns.map((c) => ({ value: c.title, fontWeight: "bold" as const, backgroundColor: "#24282c", textColor: "#ffffff", align: c.type ? ("right" as const) : ("left" as const) })),
      ...t.rows.map((r) => r.map((v, i) => v === null ? null : typeof v === "number" ? { value: t.columns[i].type === "money" ? v / 100 : v, type: Number, format: t.columns[i].type === "money" ? "#,##0.00" : "0" } : { value: v, type: String })),
    ];
    return { data, sheet: name, columns: t.columns.map((c) => ({ width: c.width ?? (c.type ? 16 : 28) })) };
  })).toBuffer();
}

// A fonte padrão do PDF só tem os caracteres do português.
export const latin = (s: string) => s.replace(/[\u00a0\u202f]/g, " ").replace(/[–—]/g, "-").replace(/[^\n\x20-\xff]/g, "?");
export function toPdf(doc: Doc): Buffer {
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  pdf.setProperties({ title: latin(doc.title), author: "MLOG" });
  pdf.setFont("helvetica", "bold").setFontSize(16).text(latin(`MLOG: ${doc.title}`), 12, 16);
  pdf.setFont("helvetica", "normal").setFontSize(10).text(latin(doc.subtitle), 12, 23);
  let y = 30;
  for (const full of doc.tables) {
    const keep = full.columns.map((c) => !c.excelOnly), t = { ...full, columns: full.columns.filter((_, i) => keep[i]), rows: full.rows.map((r) => r.filter((_, i) => keep[i])) };
    if (y > 180) { pdf.addPage(); y = 16; }
    if (doc.tables.length > 1) { pdf.setFont("helvetica", "bold").setFontSize(12).text(latin(t.title), 12, y); y += 3; }
    // Valores têm largura fixa; os textos dividem o resto da folha.
    const fixed = (c: Column) => (c.type === "money" ? (t.columns.length > 8 ? 21 : 25) : c.type ? (t.columns.length > 8 ? 10 : 18) : 0), shares = t.columns.reduce((n, c) => n + (c.type ? 0 : (c.width ?? 28)), 0), free = 273 - t.columns.reduce((n, c) => n + fixed(c), 0);
    const widths = t.columns.map((c) => fixed(c) || (free * (c.width ?? 28)) / shares);
    autoTable(pdf, {
      tableWidth: widths.reduce((a, b) => a + b, 0),
      startY: y, margin: { left: 12, right: 12, bottom: 14 }, styles: { fontSize: t.columns.length > 8 ? 7 : 8, cellPadding: 1.5, overflow: "linebreak" }, headStyles: { fillColor: [36, 40, 44] },
      head: [t.columns.map((c) => ({ content: latin(c.title), styles: { halign: c.type ? "right" : "left" } }))],
      body: t.rows.length ? t.rows.map((r) => r.map((v, i) => v === null ? "" : typeof v === "number" ? (t.columns[i].type === "money" ? latin(money(v)) : String(v)) : latin(v))) : [[{ content: "Nenhum registro no período.", colSpan: t.columns.length }]],
      columnStyles: Object.fromEntries(t.columns.map((c, i) => [i, { halign: c.type ? ("right" as const) : ("left" as const), cellWidth: widths[i] }])),
    });
    y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }
  const pages = pdf.getNumberOfPages(), stamp = latin(`Gerado em ${dateTime(new Date().toISOString())}`);
  for (let i = 1; i <= pages; i++) pdf.setPage(i).setFont("helvetica", "normal").setFontSize(8).text(`${stamp}. Página ${i} de ${pages}`, 12, 204);
  return Buffer.from(pdf.output("arraybuffer"));
}
