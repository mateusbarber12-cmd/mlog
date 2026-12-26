const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Busca por trecho, sem diferenciar acentos nem maiúsculas. */
export const matches = (text: string, query: string) => plain(text).includes(plain(query.trim()));
