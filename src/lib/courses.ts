import scripts from "./roteiros.json";

/** TreinaLog. O texto dos vídeos fica em roteiros.json. O gabarito das perguntas fica no banco, em private.course_key. */
export type CourseId = keyof typeof scripts;
type Question = { q: string; options: string[] };
type Extra = { intro: string; questions?: Question[]; note?: string; sources?: [string, string][] };
type Scene = { kind: string; title: string; lines: string[]; items?: string[] };
const extra: Record<CourseId, Extra> = {
  "boas-vindas": { intro: "Conheça a Mlog e o aplicativo em menos de um minuto." },
  integracao: { intro: "As regras da casa antes do primeiro serviço." },
  fracionada: { intro: "Várias paradas, sem trocar volume e sem perder comprovante.",
    questions: [
      { q: "Qual volume entra primeiro no caminhão?", options: ["O da primeira entrega", "O da última entrega", "Tanto faz"] },
      { q: "A embalagem já está amassada antes de carregar. O que você faz?", options: ["Fotografo e aviso antes de sair", "Só falo se o cliente reclamar", "Coloco embaixo dos outros volumes"] },
      { q: "O cliente recusou um volume. Qual é o certo?", options: ["Deixo na portaria", "Aviso no dia seguinte", "Peço o motivo por escrito, tiro fotos e aviso na hora"] }],
    sources: [["DHL: avaria de carga", "https://www.dhl.com/discover/pt-br/conselhos-de-logistica/avaria-de-carga"], ["Loggi: carga fracionada", "https://www.loggi.com/conteudos/logistica/carga-fracionada/"], ["Transp.net: ocorrências de entrega", "https://www.transp.net/blog/posts/ocorrencias-de-entrega-como-padronizar-tratar/"]] },
  defensiva: { intro: "Distância, chuva, celular e descanso para chegar bem.",
    questions: [
      { q: "O volante ficou leve na chuva. O que você faz?", options: ["Freio com força", "Viro o volante rápido", "Tiro o pé do acelerador e seguro firme"] },
      { q: "Com pista seca, qual é a distância mínima do carro da frente?", options: ["Meio segundo", "Dois segundos", "Não precisa contar"] },
      { q: "Quanto tempo seguido, no máximo, quem dirige carga como profissional pode ficar ao volante?", options: ["5h30", "8 horas", "12 horas"] }],
    note: "Orientação geral. Não substitui curso obrigatório nem as regras da empresa e da via.",
    sources: [["Código de Trânsito, artigo 67", "https://ctbdigital.com.br/artigo/art67/"], ["Código de Trânsito, artigo 252", "https://ctbdigital.com.br/artigo/art252/"], ["Detran-PR: apostila de direção defensiva", "https://www.detran.pr.gov.br/arquivos/File/habilitacao/apostilas/direcaodefensiva.pdf"], ["Portal do Trânsito: distância segura", "https://www.portaldotransito.com.br/noticias/mobilidade-e-tecnologia/seguranca/veja-como-manter-uma-distancia-segura-de-outros-veiculos/"]] },
  "nota-fiscal": { intro: "Quando emitir, o passo a passo e o que fazer se errar.",
    questions: [
      { q: "Quando o MEI precisa emitir a nota do serviço?", options: ["Quando o cliente é uma empresa", "Só no fim do ano", "Nunca"] },
      { q: "Onde a nota de serviço do MEI é emitida, sem custo?", options: ["No aplicativo do banco", "Em qualquer site que cobre taxa", "Em gov.br/nfse"] },
      { q: "Você fez um frete entre duas cidades com o seu veículo. Qual documento usar?", options: ["Sempre a nota de serviço", "Em geral, o CT-e. Confirmo com um contador", "Nenhum"] }],
    note: "Conteúdo informativo. Para o seu caso, confirme com um contador ou com a Sefaz da Bahia.",
    sources: [["Governo Federal: perguntas sobre a NFS-e", "https://www.gov.br/nfse/pt-br/perguntas-frequentes"], ["Governo Federal: emitir a NFS-e", "https://www.gov.br/pt-br/servicos/emitir-nota-fiscal-de-servico-eletronica"], ["Sefaz-BA: aviso sobre o CT-e", "https://www.sefaz.ba.gov.br/especiais/aviso_obrigatoriedade_cte.html"]] },
};
export const courses = (Object.keys(scripts) as CourseId[]).map((id) => ({ id, title: scripts[id].title, scenes: scripts[id].scenes as Scene[], ...extra[id] }));
export type Course = (typeof courses)[number];
export const course = (id: string) => courses.find((c) => c.id === id);
export const courseTitle = (id: string) => course(id)?.title ?? id;
/** Código do certificado em grupos de quatro, mais fácil de ler e digitar. */
export const certificateCode = (code: string) => code.match(/.{1,4}/g)!.join("-");
