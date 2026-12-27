export type PartyAddress = { street?: string | null; street_number?: string | null; district?: string | null; city: string | null; state: string | null };
/** Endereço do cadastro, para identificar a parte no contrato. */
export const partyAddress = (p: PartyAddress) => { const t = [p.street, p.street_number, p.district, p.city && [p.city, p.state].filter(Boolean).join("/")].filter(Boolean).join(", "); return t && `, ${t}`; };
