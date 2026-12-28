import seconds from "./duracoes.json";
import scripts from "./roteiros.json";

/** TreinaLog. Aulas e perguntas ficam em roteiros.json. O gabarito fica só no banco: private.lesson_key (aulas) e private.course_key (prova). */
export type CourseId = keyof typeof scripts;
type Question = { q: string; options: string[] };
type Extra = { intro: string; goals?: string[]; exam?: Question[]; note?: string; sources?: [string, string][] };
type Scene = { kind: string; title: string; lines: string[]; items?: string[] };
export type Lesson = { id: string; title: string; scenes: Scene[]; q?: string; options?: string[] };
const extra: Record<CourseId, Extra> = {
  integracao: { intro: "Conheça a Mlog, o aplicativo e as regras da casa." },
  fracionada: { intro: "Várias paradas, sem trocar volume e sem perder comprovante.",
    goals: ["Conferir a carga antes de sair", "Arrumar o baú na ordem das paradas", "Atender bem e registrar a entrega", "Resolver avaria, falta e recusa"],
    exam: [
      { q: "Qual parada fica mais perto da porta do baú?", options: ["A última", "A primeira", "Qualquer uma"] },
      { q: "O cliente recusou um volume. Qual é o certo?", options: ["Deixo na portaria", "Aviso no dia seguinte", "Peço o motivo por escrito, tiro fotos e aviso na hora"] },
      { q: "O que não pode faltar no canhoto?", options: ["Nome legível, assinatura e data", "Só um rabisco", "O telefone do motorista"] },
      { q: "Você achou no baú um volume de outro cliente. O que faz?", options: ["Entrego assim mesmo", "Deixo na calçada", "Separo e aviso a empresa"] },
      { q: "Como empilhar os volumes?", options: ["Pesado embaixo, leve e frágil em cima", "Frágil embaixo", "Do jeito que couber"] }],
    sources: [["DHL: avaria de carga", "https://www.dhl.com/discover/pt-br/conselhos-de-logistica/avaria-de-carga"], ["Loggi: carga fracionada", "https://www.loggi.com/conteudos/logistica/carga-fracionada/"], ["Transp.net: ocorrências de entrega", "https://www.transp.net/blog/posts/ocorrencias-de-entrega-como-padronizar-tratar/"]] },
  "nota-fiscal": { intro: "Quando emitir, o passo a passo e o que fazer se errar.",
    goals: ["Saber quando a nota é obrigatória", "Separar os dados antes de começar", "Emitir pelo site oficial, sem custo", "Corrigir uma nota errada"],
    exam: [
      { q: "Onde a nota de serviço do MEI é emitida, sem custo?", options: ["No aplicativo do banco", "Em qualquer site que cobre taxa", "Em gov.br/nfse"] },
      { q: "Você fez um frete entre duas cidades com o seu veículo. Qual documento usar?", options: ["Sempre a nota de serviço", "Em geral, o CT-e. Confirmo com um contador", "Nenhum"] },
      { q: "O que separar antes de emitir?", options: ["Só o nome do cliente", "CNPJ do cliente, data, cidade, descrição e valor", "Uma foto do caminhão"] },
      { q: "O cliente é pessoa física. Quando o MEI é obrigado a emitir?", options: ["Nunca", "Sempre", "Quando o cliente pede a nota"] }],
    note: "Conteúdo informativo. Para o seu caso, confirme com um contador ou com a Sefaz da Bahia.",
    sources: [["Governo Federal: perguntas sobre a NFS-e", "https://www.gov.br/nfse/pt-br/perguntas-frequentes"], ["Governo Federal: emitir a NFS-e", "https://www.gov.br/pt-br/servicos/emitir-nota-fiscal-de-servico-eletronica"], ["Sefaz-BA: aviso sobre o CT-e", "https://www.sefaz.ba.gov.br/especiais/aviso_obrigatoriedade_cte.html"]] },
};
export const courses = (Object.keys(scripts) as CourseId[]).map((id) => ({ id, title: scripts[id].title, lessons: scripts[id].lessons as Lesson[], ...extra[id] }));
export type Course = (typeof courses)[number];
export const course = (id: string) => courses.find((c) => c.id === id);
/** Curso retirado do catálogo continua com nome no certificado de quem já concluiu. */
const retired: Record<string, string> = { defensiva: "Direção defensiva" };
export const courseTitle = (id: string) => course(id)?.title ?? retired[id] ?? id;
const time = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min${Math.round(s % 60) ? ` ${Math.round(s % 60)} s` : ""}`);
/** Duração do vídeo de uma aula. */
export const lessonTime = (file: string) => time((seconds as Record<string, number>)[file] ?? 0);
export const courseMinutes = (c: Course) => Math.max(1, Math.round(c.lessons.reduce((n, l) => n + ((seconds as Record<string, number>)[`${c.id}-${l.id}`] ?? 0), 0) / 60));
/** Código do certificado em grupos de quatro, mais fácil de ler e digitar. */
export const certificateCode = (code: string) => code.match(/.{1,4}/g)!.join("-");
