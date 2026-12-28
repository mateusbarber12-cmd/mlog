import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { APP_NAME } from "./brand";
import { LOGO_WHITE } from "./certificate-logo";
import { certificateCode, courseTitle } from "./courses";
import { latin } from "./export-file";
import { date } from "./format";

/** Certificado em A4 deitado. A conferência do código é pública, em /certificado. */
export function certificatePdf(c: { name: string; course: string; code: string; completed_at: string }): Buffer {
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "landscape" }), title = courseTitle(c.course);
  const text = (t: string, y: number, size: number, color: string, bold = false) => { pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(color); const lines = pdf.splitTextToSize(latin(t), 176) as string[]; pdf.text(lines, 98, y, { lineHeightFactor: 1.2 }); return y + (lines.length - 1) * size * 0.42; };
  pdf.setProperties({ title: latin(`Certificado: ${title}`), author: "Mlog" });
  pdf.setFillColor("#0c2a46").rect(0, 0, 82, 210, "F").setFillColor("#f47a20").rect(82, 0, 3, 210, "F");
  pdf.addImage(LOGO_WHITE, "PNG", 12, 22, 58, 15.6);
  pdf.setFillColor("#f47a20").triangle(28, 134, 41, 134, 27, 166, "F").triangle(41, 134, 54, 134, 55, 166, "F").circle(41, 112, 25, "F").setFillColor("#0c2a46").circle(41, 112, 20, "F");
  pdf.setDrawColor("#ffffff").setLineWidth(2.6).setLineCap("round").line(32.5, 112.5, 38.5, 118.5).line(38.5, 118.5, 50, 105.5);
  pdf.setFont("helvetica", "bold").setFontSize(15).setTextColor("#ffffff").text("TreinaLog", 41, 184, { align: "center" });
  pdf.setFont("helvetica", "normal").setFontSize(10).text(APP_NAME, 41, 190, { align: "center" });
  text(`CERTIFICADO ${APP_NAME.toUpperCase()}`, 36, 14, "#a84300", true);
  text("Certificamos que", 58, 13, "#4a5057");
  let y = text(c.name, 72, c.name.length > 32 ? 23 : 29, "#0c2a46", true);
  y = text("concluiu o curso on-line", y + 15, 13, "#4a5057");
  y = text(title, y + 13, 23, "#0c2a46", true);
  text("e acertou todas as perguntas de verificação.", y + 12, 13, "#4a5057");
  pdf.setDrawColor("#d5d8db").setLineWidth(0.3).line(98, 154, 274, 154);
  text(`Concluído em ${date(c.completed_at)}`, 164, 12, "#24282c", true);
  text(`Código ${certificateCode(c.code)}`, 171, 12, "#24282c");
  text(`Confira em mlogsolucoes.com.br/certificado/${c.code}`, 178, 11, "#24282c");
  const url = `https://mlogsolucoes.com.br/certificado/${c.code}`, qr = QRCode.create(url, { errorCorrectionLevel: "M" }).modules, unit = 27 / qr.size;
  pdf.setFillColor("#0c2a46");
  for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) if (qr.get(y, x)) pdf.rect(247 + x * unit, 157 + y * unit, unit + 0.02, unit + 0.02, "F");
  text("Curso livre, gratuito e de curta duração, oferecido pela Mlog. Não é reconhecido pelo MEC, não habilita para profissão regulamentada e não substitui curso obrigatório.", 190, 8.5, "#5a6066");
  return Buffer.from(pdf.output("arraybuffer"));
}
