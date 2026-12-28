/** Contratos que o cadastro precisa aceitar. A mesma regra está em private.contracts_of, no banco. */
export const contractsOf = (kinds: string[]) => [...(kinds.some((k) => k !== "carrier") ? ["professional"] : []), ...(kinds.includes("carrier") ? ["carrier"] : [])] as ("professional" | "carrier")[];
export const contractNames = { company: "Empresas", professional: "Motorista e ajudante", carrier: "Transportador com veículo" } as const;
export type PartyAddress = { street?: string | null; street_number?: string | null; district?: string | null; city: string | null; state: string | null };
/** Endereço do cadastro, para identificar a parte no contrato. */
export const partyAddress = (p: PartyAddress) => { const t = [p.street, p.street_number, p.district, p.city && [p.city, p.state].filter(Boolean).join("/")].filter(Boolean).join(", "); return t && `, ${t}`; };
