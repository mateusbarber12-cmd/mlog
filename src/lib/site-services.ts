import type { StaticImageData } from "next/image";
import ajudante from "@/assets/ajudante.jpg";
import motorista from "@/assets/motorista.jpg";
import carga from "@/assets/carga.jpg";
import deposito from "@/assets/auxiliar-deposito.jpg";
import equipe from "@/assets/equipe.jpg";
import servicosGerais from "@/assets/auxiliar-servicos-gerais.jpg";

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
    slug: "auxiliar-de-logistica", name: "Auxiliar de logística", title: "Auxiliar de logística por diária na Bahia", photo: deposito, photoAlt: "Auxiliar de depósito com uniforme da Mlog segurando uma caixa",
    description: "Contrate auxiliar de logística ou de depósito por diária para separar, conferir, carregar e descarregar mercadoria na Bahia.",
    heading: "Auxiliar de logística para o seu depósito", lead: "Quem recebe, separa, confere e movimenta a mercadoria. Também conhecido como auxiliar de depósito.",
    tasks: ["Separação e conferência de pedidos", "Carga e descarga", "Recebimento e organização do estoque", "Embalagem e expedição"],
    inform: ["Cidade e endereço", "Quantidade de dias e horário", "O que será feito e o peso dos volumes", "Valor da diária"],
    faq: [["É a mesma coisa que auxiliar de depósito?", "Na prática, sim. Usamos auxiliar de logística porque inclui o depósito e também a carga, a descarga e a expedição."], ["Inclui operar empilhadeira?", "Não. Operar empilhadeira exige treinamento e habilitação específicos."], taxa, onde],
  },
  {
    slug: "auxiliar-de-servicos-gerais", name: "Auxiliar de serviços gerais", title: "Auxiliar de serviços gerais na Bahia", photo: servicosGerais, photoAlt: "Profissional de serviços gerais com uniforme da Mlog e carrinho de limpeza",
    description: "Contrate auxiliar de serviços gerais por diária para limpeza, organização e apoio na sua empresa, em toda a Bahia.",
    heading: "Auxiliar de serviços gerais por diária", lead: "Apoio para manter o ambiente da sua empresa limpo, organizado e funcionando.",
    tasks: ["Limpeza de lojas, escritórios e galpões", "Organização de ambientes", "Apoio em eventos e mudanças", "Cobertura de faltas e férias"],
    inform: ["Cidade e endereço", "Quantidade de dias e horário", "O que será feito em cada dia", "Valor da diária"],
    faq: [["Quem fornece os produtos e equipamentos?", "Sua empresa. Informe na publicação o que estará disponível no local."], ["Inclui elétrica ou trabalho em altura?", "Não. Essas atividades exigem treinamento e habilitação específicos."], taxa, onde],
  },
  {
    slug: "ajudante-por-diaria", name: "Ajudante por diária", title: "Ajudante por diária na Bahia", photo: ajudante, photoAlt: "Caixas de vários tamanhos dentro de uma van de entregas",
    description: "Contrate ajudantes por diária para apoiar entregas e operações em qualquer cidade da Bahia.",
    heading: "Ajudante por diária quando você precisar", lead: "Reforce a equipe pelo número de dias que a operação pedir, sem complicar o seu planejamento.",
    tasks: ["Apoio ao motorista nas entregas", "Carga e descarga nos clientes", "Reforço em dias de pico", "Apoio em mudanças e eventos"],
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
