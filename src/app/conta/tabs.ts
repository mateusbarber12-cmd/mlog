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

/** Painel da empresa e da Mlog no celular: título da barra, seta de voltar e se o título da página continua visível. */
const companyScreens: [RegExp, Screen][] = [
  [/^\/conta\/servicos\/novo$/, { title: "Contratar" }], [/^\/conta\/servicos$/, { title: "Meus serviços" }], [/^\/conta\/servicos\/[^/]+$/, { title: "Serviço", back: "/conta/servicos", own: true }],
  [/^\/conta\/extrato/, { title: "Minha Carteira" }], [/^\/conta$/, { title: "Empresa", own: true }],
  [/^\/conta\/ocorrencias\/nova$/, { title: "Registrar ocorrência", back: "/conta/ocorrencias" }],
  ...([["ocorrencias", "Ocorrências"], ["veiculos", "Veículos com motorista"], ["favoritos", "Favoritos"], ["relatorios", "Relatórios"], ["simulador", "Simular custo"], ["avisos", "Avisos"], ["ajuda", "Central de ajuda"]].map(([p, title]) => [new RegExp(`^/conta/${p}$`), { title, back: "/conta/inicio" }]) as [RegExp, Screen][]),
  ...([["contrato", "Contrato e privacidade"], ["privacidade", "Contrato e privacidade"], ["perfil", "Meu perfil"], ["excluir", "Excluir minha conta"]].map(([p, title]) => [new RegExp(`^/conta/${p}$`), { title, back: "/conta" }]) as [RegExp, Screen][]),
];
export const companyScreen = (path: string): Screen => companyScreens.find(([re]) => re.test(path))?.[1] ?? { title: "Mlog", back: "/conta/inicio", own: true };

const adminTitles: Record<string, string> = { "/admin": "Dashboard", "/admin/servicos": "Serviços", "/admin/ocorrencias": "Ocorrências", "/admin/empresas": "Empresas", "/admin/profissionais": "Profissionais", "/admin/risco": "Gerenciadora de risco", "/admin/financeiro": "Financeiro", "/admin/contatos": "Contatos do site", "/admin/configuracoes": "Regras comerciais", "/admin/equipe": "Equipe", "/admin/auditoria": "Auditoria" };
export function adminScreen(path: string): Screen {
  if (adminTitles[path]) return { title: adminTitles[path] };
  const up = path.split("/").slice(0, 3).join("/");
  return up === "/admin/configuracoes" ? { title: adminTitles[up] } : { title: adminTitles[up] ?? "Painel", back: adminTitles[up] ? up : "/admin", own: true };
}
