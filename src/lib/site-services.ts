import type { StaticImageData } from "next/image";
import caminhao from "@/assets/caminhao.jpg";
import carga from "@/assets/carga.jpg";
import deposito from "@/assets/deposito.jpg";
import profissional from "@/assets/profissional.jpg";

/** Páginas públicas de cada serviço, usadas também no rodapé e no sitemap. */
export type SiteService = { slug: string; name: string; title: string; description: string; heading: string; lead: string; photo: StaticImageData; photoAlt: string; tasks: string[]; inform: string[]; faq: [string, string][] };

const taxa: [string, string] = ["Quanto custa?", "Sua empresa informa o valor do profissional, respeitando o mínimo definido pela MLOG. A taxa administrativa é somada e aparece separada antes de publicar."];
const onde: [string, string] = ["Em quais cidades posso contratar?", "Você pode publicar em qualquer cidade da Bahia. A quantidade de profissionais depende dos cadastros em cada região."];

export const siteServices: SiteService[] = [
  {
    slug: "motorista-por-diaria", name: "Motorista por diária", title: "Motorista por diária na Bahia", photo: profissional, photoAlt: "Profissional de capacete e camisa polo azul-marinho da MLOG, com os braços cruzados",
    description: "Contrate motorista por diária para dirigir o veículo da sua empresa em qualquer cidade da Bahia.",
    heading: "Motorista por diária para o seu veículo", lead: "Cubra faltas, férias e dias de mais movimento. Sua empresa fornece o veículo e o motorista dirige.",
    tasks: ["Entregas urbanas e rotas diárias", "Cobertura de férias e faltas", "Reforço em dias de pico", "De moto a carreta, conforme a CNH"],
    inform: ["Cidade e endereço de início", "Quantidade de dias e horário", "Tipo de veículo", "Valor da diária"],
    faq: [["O motorista tem a CNH certa?", "Só profissionais com a categoria exigida para o veículo podem se candidatar. A MLOG confere o documento no cadastro."], taxa, onde],
  },
  {
    slug: "motorista-por-viagem", name: "Motorista por viagem", title: "Motorista por viagem na Bahia", photo: caminhao, photoAlt: "Caminhão em uma estrada",
    description: "Contrate motorista para uma viagem com o veículo da sua empresa, saindo de qualquer cidade da Bahia.",
    heading: "Motorista para a sua próxima viagem", lead: "Publique a origem, o destino e o prazo. O valor é combinado por viagem, com o veículo da sua empresa.",
    tasks: ["Viagens entre cidades", "Transferência entre filiais", "Entrega ou retirada de veículo", "Demandas fora da rotina"],
    inform: ["Local de saída e de entrega", "Data, horário e prazo", "Tipo de veículo e de carga", "Valor da viagem"],
    faq: [["Como sei que a entrega foi feita?", "O motorista registra a entrega com comprovante, e sua empresa confere antes de confirmar o serviço."], taxa, onde],
  },
  {
    slug: "ajudante-por-diaria", name: "Ajudante por diária", title: "Ajudante por diária na Bahia", photo: deposito, photoAlt: "Corredor de um depósito com mercadorias",
    description: "Contrate ajudantes por diária para apoiar entregas e operações em qualquer cidade da Bahia.",
    heading: "Ajudante por diária quando você precisar", lead: "Reforce a equipe pelo número de dias que a operação pedir, sem complicar o seu planejamento.",
    tasks: ["Apoio ao motorista nas entregas", "Separação e organização de mercadorias", "Reforço em dias de pico", "Apoio em mudanças e eventos"],
    inform: ["Cidade e endereço", "Quantidade de dias e horário", "O que será feito", "Valor da diária"],
    faq: [["Preciso de mais de um ajudante. Como faço?", "Publique um serviço para cada ajudante. Assim cada um tem o próprio registro e valor."], taxa, onde],
  },
  {
    slug: "carga-e-descarga", name: "Carga e descarga", title: "Ajudante de carga e descarga na Bahia", photo: carga, photoAlt: "Van aberta, cheia de caixas",
    description: "Encontre ajudantes para carga e descarga de caminhões em qualquer cidade da Bahia, por diária.",
    heading: "Ajudantes para carga e descarga", lead: "Publique o dia, o local e o tipo de carga, e escolha entre os ajudantes interessados.",
    tasks: ["Carregamento de caminhões", "Descarga em lojas e depósitos", "Movimentação de caixas e volumes", "Organização da carga no baú"],
    inform: ["Local da carga ou descarga", "Dia e horário", "Tipo e peso aproximado dos volumes", "Valor da diária"],
    faq: [["A MLOG fornece equipamento?", "Não. Informe na publicação o que o local oferece e o que o ajudante precisa levar."], taxa, onde],
  },
];
