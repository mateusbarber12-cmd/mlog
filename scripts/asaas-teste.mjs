// Conferência temporária da chave de teste durante a publicação de prévia. Mostra só o resultado, nunca a chave.
if (process.env.VERCEL_ENV === "preview") {
  const key = process.env.ASAAS_API_KEY ?? "";
  if (!key.startsWith("$aact_hmlg_")) console.log("ASAAS:", key ? "formato errado" : "sem chave");
  else for (const path of ["finance/balance", "pix/addressKeys?limit=1", "webhooks?limit=1"]) {
    const r = await fetch(`https://api-sandbox.asaas.com/v3/${path}`, { headers: { access_token: key, "User-Agent": "Mlog" } });
    const b = await r.json().catch(() => null);
    console.log("ASAAS:", path, r.status, b?.errors?.[0]?.code ?? "", "totalCount" in (b ?? {}) ? `itens ${b.totalCount}` : "");
  }
}
