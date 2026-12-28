// Temporário: ensaia o boleto no Asaas de teste.
const k = process.env.ASAAS_API_KEY; if (!k?.startsWith("$aact_hmlg_")) { console.log("ASAAS> sem chave"); process.exit(0); }
const c = async (m, p, b) => { const r = await fetch("https://api-sandbox.asaas.com/v3/" + p, { method: m, headers: { access_token: k, "User-Agent": "Mlog", "content-type": "application/json" }, body: b && JSON.stringify(b) }); const j = await r.json().catch(() => null); return [r.status, j]; };
const log = (...a) => console.log("ASAAS>", ...a.map((x) => typeof x === "string" ? x : JSON.stringify(x)).map((x) => x.slice(0, 700)));
const [, cs] = await c("GET", "customers?cpfCnpj=11222333000181&limit=1"), cus = cs.data[0]?.id;
const due = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
for (const value of [3, 120]) {
  const [s, p] = await c("POST", "payments", { customer: cus, billingType: "BOLETO", value, dueDate: due, description: "Saldo Mlog", externalReference: "ensaio-boleto", daysAfterDueDateToRegistrationCancellation: 1 });
  log("criar", value, s, s === 200 ? { id: p.id, status: p.status, bankSlipUrl: p.bankSlipUrl, invoiceUrl: p.invoiceUrl, canBePaidAfterDueDate: p.canBePaidAfterDueDate, netValue: p.netValue } : p);
  if (s !== 200) continue;
  log("linha", ...(await c("GET", `payments/${p.id}/identificationField`)));
  log("pix do boleto", (await c("GET", `payments/${p.id}/pixQrCode`))[0]);
  const f = await fetch(p.bankSlipUrl, { redirect: "manual" }); log("pdf", f.status, f.headers.get("content-type") ?? "");
  const [cs2, x] = await c("POST", `sandbox/payment/${p.id}/confirm`); log("confirmar", cs2, x?.status ?? x);
  const [, y] = await c("GET", `payments/${p.id}`); log("depois", y.status, { credit: y.creditDate, est: y.estimatedCreditDate, net: y.netValue, conf: y.confirmedDate });
  if (y.status !== "RECEIVED") { const [ds, q] = await c("POST", "payments", { customer: cus, billingType: "BOLETO", value: 7, dueDate: due }); log("apagar", ds, (await c("DELETE", `payments/${q.id}`))[0]); }
}
