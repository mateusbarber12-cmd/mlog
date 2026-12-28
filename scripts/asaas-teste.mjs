// Temporário: exercita o depósito no Asaas de teste durante a prévia. Nunca mostra a chave.
if (process.env.VERCEL_ENV === "preview") {
  const key = process.env.ASAAS_API_KEY ?? "";
  if (!key.startsWith("$aact_hmlg_")) throw new Error("só com chave de teste");
  const call = async (method, path, body) => {
    const r = await fetch(`https://api-sandbox.asaas.com/v3/${path}`, { method, headers: { access_token: key, "User-Agent": "Mlog", "content-type": "application/json" }, body: body && JSON.stringify(body) });
    const b = await r.json().catch(() => null);
    const short = JSON.stringify(b, (k, v) => (k === "encodedImage" ? "…" : v))?.slice(0, 700);
    console.log("ASAAS>", method, path.replace(/(pay|cus)_\w+/, "$1_X"), r.status, short?.replaceAll('"', "'"));
    return b;
  };
  const keys = await call("GET", "pix/addressKeys?limit=1");
  if (!keys?.totalCount) await call("POST", "pix/addressKeys", { type: "EVP" });
  const c = await call("POST", "customers", { name: "Empresa de teste Mlog", cpfCnpj: "11222333000181", notificationDisabled: true });
  if (c?.id) {
    const p = await call("POST", "payments", { customer: c.id, billingType: "PIX", value: 30, dueDate: new Date(Date.now() + 864e5).toISOString().slice(0, 10), description: "Saldo Mlog", externalReference: "teste-mlog" });
    if (p?.id) { await call("GET", `payments/${p.id}/pixQrCode`); await call("POST", `sandbox/payment/${p.id}/confirm`); await call("GET", `payments/${p.id}`); }
  }
}
