// Temporário: exercita o depósito no Asaas de teste durante a prévia. Nunca mostra a chave.
if (process.env.VERCEL_ENV === "preview") {
  const key = process.env.ASAAS_API_KEY ?? "";
  if (!key.startsWith("$aact_hmlg_")) throw new Error("só com chave de teste");
  const call = async (method, path, body) => {
    const r = await fetch(`https://api-sandbox.asaas.com/v3/${path}`, { method, headers: { access_token: key, "User-Agent": "Mlog", "content-type": "application/json" }, body: body && JSON.stringify(body) });
    const b = await r.json().catch(() => null);
    const short = JSON.stringify(b, (k, v) => (k === "encodedImage" ? "…" : v))?.slice(0, 1100);
    console.log("ASAAS>", method, path.replace(/(pay|cus)_\w+/, "$1_X"), r.status, short?.replaceAll('"', "'"));
    return b;
  };
  const cs = await call("GET", "customers?cpfCnpj=11222333000181&limit=1");
  const ref = "ensaio-" + Date.now();
  const p = await call("POST", "payments", { customer: cs.data[0].id, billingType: "PIX", value: 500, dueDate: new Date(Date.now() + 864e5).toISOString().slice(0, 10), description: "Saldo Mlog", externalReference: ref });
  await call("GET", `payments/${p.id}/pixQrCode`);
  await call("GET", `payments?externalReference=${ref}&limit=1`);
  await call("POST", `sandbox/payment/${p.id}/confirm`);
  await call("GET", "finance/balance");
  const t = await call("POST", "transfers", { value: 10, pixAddressKey: "cliente-a00001@pix.bcb.gov.br", pixAddressKeyType: "EMAIL", operationType: "PIX", description: "Servico Mlog", externalReference: ref });
  if (t?.id) { await new Promise((r) => setTimeout(r, 5000)); await call("GET", `transfers/${t.id}`); await call("GET", "transfers?limit=1"); }
  const w = await call("POST", "webhooks", { name: "ensaio", url: "https://mlogsolucoes.com.br/api/parceiro/webhook", enabled: false, interrupted: false, apiVersion: 3, authToken: crypto.randomUUID() + crypto.randomUUID(), sendType: "NON_SEQUENTIALLY", events: ["PAYMENT_RECEIVED", "PAYMENT_DELETED", "PAYMENT_REFUNDED", "TRANSFER_DONE", "TRANSFER_FAILED", "TRANSFER_CANCELLED"] });
  if (w?.id) await call("DELETE", `webhooks/${w.id}`);
}
