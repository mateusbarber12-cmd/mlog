/** Abas do aplicativo do profissional, na ordem do menu de baixo. */
export const tabs = ["/conta/inicio", "/conta/ofertas", "/conta/servicos", "/conta/treinalog", "/conta/extrato"];

/** Telas internas: endereço, título da barra, para onde a seta volta e se o título da página continua visível. */
const inner: [RegExp, string, string, boolean?][] = [
  [/^\/conta\/ofertas\/[^/]+$/, "Oferta", "/conta/ofertas", true], [/^\/conta\/servicos\/[^/]+$/, "Serviço", "/conta/servicos", true],
  [/^\/conta\/treinalog\/([^/]+)\/aula\/[^/]+$/, "Aula", "/conta/treinalog/$1", true], [/^\/conta\/treinalog\/[^/]+$/, "Curso", "/conta/treinalog", true],
  [/^\/conta\/integracao\/[^/]+$/, "Aula", "/conta/integracao", true], [/^\/conta\/integracao$/, "Integração", "/conta/treinalog", true],
  [/^\/conta\/ocorrencias\/nova$/, "Registrar ocorrência", "/conta/ocorrencias"], [/^\/conta\/ocorrencias$/, "Ocorrências", "/conta"], [/^\/conta\/cadastro$/, "Meu cadastro", "/conta", true],
  [/^\/conta\/(contrato|privacidade)$/, "Contrato e privacidade", "/conta"], [/^\/conta\/avaliacoes$/, "Pontos e avaliações", "/conta"], [/^\/conta\/foto$/, "Foto de perfil", "/conta"],
  [/^\/conta\/excluir$/, "Excluir minha conta", "/conta"], [/^\/conta\/ajuda$/, "Central de ajuda", "/conta/inicio"], [/^\/conta\/avisos$/, "Avisos", "/conta/inicio"], [/^\/conta$/, "Meu perfil", "/conta/inicio", true],
];
const tabTitles: Record<string, string> = { "/conta/ofertas": "Ofertas", "/conta/servicos": "Meus serviços", "/conta/treinalog": "TreinaLog", "/conta/extrato": "Meus ganhos" };

export type Screen = { title: string; back?: string; own?: boolean };
export function screenOf(path: string): Screen {
  if (tabTitles[path]) return { title: tabTitles[path] };
  for (const [re, title, back, own] of inner) if (re.test(path)) return { title, back: path.replace(re, back), own };
  return { title: "Mlog Conecta", back: "/conta/inicio", own: true };
}
