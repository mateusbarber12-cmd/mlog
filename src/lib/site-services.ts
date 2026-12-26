import type { StaticImageData } from "next/image";
import ajudante from "@/assets/auxiliar-deposito.jpg";
import motorista from "@/assets/motorista.jpg";
import equipe from "@/assets/equipe.jpg";

/** Páginas públicas de cada serviço, usadas também no rodapé e no sitemap. */
export type SiteService = { slug: string; name: string; title: string; description: string; heading: string; lead: string; photo: StaticImageData; photoAlt: string; tasks: string[]; inform: string[]; faq: [string, string][] };

const taxa: [string, string] = ["Quanto custa?", "Sua empresa informa o valor do profissional, respeitando o mínimo definido pela MLOG. A taxa administrativa é somada e aparece separada antes de publicar."];
const onde: [string, string] = ["Em quais cidades posso contratar?", "Você pode publicar em qualquer cidade da Bahia. A quantidade de profissionais depende dos cadastros em cada região."];

export const siteServices: SiteService[] = [
  {
    slug: "motorista-por-diaria", name: "Motorista por diária", title: "Motorista por diária na Bahia", photo: equipe, photoAlt: "Equipe de três profissionais com uniforme da Mlog em um galpão",
    description: "Contrate motorista por diária para dirigir o veículo da sua empresa em qualquer cidade da Bahia.",
    heading: "Motorista por diária para o seu veículo", lead: "Cubra faltas, férias e dias de mais movimento. Sua empresa fornece o veículo e o motorista dirige.",
    tasks: ["Entregas urbanas e rotas diárias", "Cobertura de férias e faltas", "Reforço em dias de pico", "De moto a carreta, conforme a CNH"],
    inform: ["Cidade e endereço de início", "Quantidade de dias e horário", "Tipo de veículo", "Valor da diária"],
    faq: [["O motorista tem a CNH certa?", "Só profissionais com a categoria exigida para o veículo podem se candidatar. A MLOG confere o documento no cadastro."], taxa, onde],
  },
  {
    slug: "motorista-por-viagem", name: "Motorista por viagem", title: "Motorista por viagem na Bahia", photo: motorista, photoAlt: "Motorista com uniforme da Mlog ao lado de um caminhão branco",
    description: "Contrate motorista para uma viagem com o veículo da sua empresa, saindo de qualquer cidade da Bahia.",
    heading: "Motorista para a sua próxima viagem", lead: "Publique a origem, o destino e o prazo. O valor é combinado por viagem, com o veículo da sua empresa.",
    tasks: ["Viagens entre cidades", "Transferência entre filiais", "Entrega ou retirada de veículo", "Demandas fora da rotina"],
    inform: ["Local de saída e de entrega", "Data, horário e prazo", "Tipo de veículo e de carga", "Valor da viagem"],
    faq: [["Como sei que a entrega foi feita?", "O motorista registra a entrega com comprovante, e sua empresa confere antes de confirmar o serviço."], taxa, onde],
  },
  {
    slug: "ajudante-por-diaria", name: "Ajudante por diária", title: "Ajudante por diária na Bahia", photo: ajudante, photoAlt: "Ajudante com uniforme da Mlog segurando uma caixa",
    description: "Contrate ajudantes por diária para apoiar entregas e operações em qualquer cidade da Bahia.",
    heading: "Ajudante por diária quando você precisar", lead: "Reforce a equipe pelo número de dias que a operação pedir, sem complicar o seu planejamento.",
    tasks: ["Apoio ao motorista nas entregas", "Carga e descarga nos clientes", "Reforço em dias de pico", "Apoio em mudanças e eventos"],
    inform: ["Cidade e endereço", "Quantidade de dias e horário", "O que será feito", "Valor da diária"],
    faq: [["Preciso de mais de um ajudante. Como faço?", "Publique um serviço para cada ajudante. Assim cada um tem o próprio registro e valor."], ["Preciso de uma equipe fixa. É aqui?", "Para necessidade contínua, conheça a terceirização da Mlog, com equipe coordenada e valor definido em proposta."], taxa, onde],
  },
];
