if (process.env.VERCEL_ENV === "preview" && process.env.ASAAS_API_KEY?.startsWith("$aact_hmlg_")) {
  const call = async (method, path, body) => {
    const r = await fetch(`https://api-sandbox.asaas.com/v3/${path}`, { method, headers: { access_token: process.env.ASAAS_API_KEY, "User-Agent": "Mlog", "content-type": "application/json" }, body: body && JSON.stringify(body) });
    const b = await r.json().catch(() => null); console.log("ASAAS>", method, path, r.status, JSON.stringify(b, (k, v) => (k === "authToken" ? undefined : v))?.slice(0, 420).replaceAll('"', "'")); return b;
  };
  await call("GET", "transfers?limit=2"); await call("GET", "myAccount/status");
  const w = await call("POST", "webhooks", { name: "ensaio", url: "https://mlogsolucoes.com.br/api/parceiro/webhook", email: "avisos@mlogsolucoes.com.br", enabled: false, interrupted: false, apiVersion: 3, authToken: crypto.randomUUID() + crypto.randomUUID(), sendType: "NON_SEQUENTIALLY", events: ["PAYMENT_RECEIVED", "PAYMENT_DELETED", "PAYMENT_REFUNDED", "TRANSFER_DONE", "TRANSFER_FAILED", "TRANSFER_CANCELLED"] });
  if (w?.id) await call("DELETE", `webhooks/${w.id}`);
}
