import { jsPDF } from "jspdf";
import { isHeading } from "@/components/contract-text";
import { latin } from "./export-file";
import { cnpj, cpf, dateTime } from "./format";

type Acceptance = { professional_id: string | null; party_name: string; party_document: string; signer_name: string; signer_role: string; signer_email: string; accepted_at: string; body_hash: string };
export function contractPdf(v: { number: number; title: string; body: string }, a?: Acceptance | null, party?: string): Buffer {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let y = 20;
  const write = (text: string, size: number, bold = false, before = 0) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
    y += before;
    for (const line of pdf.splitTextToSize(latin(text), 170) as string[]) { if (y > 278) { pdf.addPage(); y = 20; pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size); } pdf.text(line, 20, y); y += size * 0.5; }
  };
  pdf.setProperties({ title: latin(v.title), author: "MLOG" });
  write(v.title, 15, true); write(`MLOG, versão ${v.number}`, 10, false, 1);
  if (party) write(party, 10, false, 1.2);
  y += 3;
  for (const l of v.body.split("\n")) if (l.trim()) write(l, isHeading(l) ? 11 : 10, isHeading(l), isHeading(l) ? 4 : 1.2);
  if (a) {
    write("REGISTRO DO ACEITE", 11, true, 8);
    for (const l of [`${a.professional_id ? "Profissional" : "Contratante"}: ${a.party_name}, ${a.party_document.length === 11 ? `CPF ${cpf(a.party_document)}` : `CNPJ ${cnpj(a.party_document)}`}`, `Aceito por: ${a.signer_name}${a.professional_id ? "" : `, ${a.signer_role}`} (${a.signer_email})`, `Data e hora: ${dateTime(a.accepted_at)}, horário da Bahia`, `Código do texto (SHA-256): ${a.body_hash}`]) write(l, 10, false, 1.2);
  }
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) pdf.setPage(i).setFont("helvetica", "normal").setFontSize(8).text(`Página ${i} de ${pages}`, 20, 289);
  return Buffer.from(pdf.output("arraybuffer"));
}
