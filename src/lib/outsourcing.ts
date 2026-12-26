/** Conteúdo e opções da página de terceirização. As opções do formulário são gravadas com estes nomes. */
import type { StaticImageData } from "next/image";
import caminhao from "@/assets/caminhao.jpg";
import carga from "@/assets/carga.jpg";
import deposito from "@/assets/deposito.jpg";
import servicosGerais from "@/assets/servicos-gerais.jpg";

export const outsourcingServices: { name: string; text: string; tasks: string[]; photo: StaticImageData; alt: string }[] = [
  { name: "Limpeza e serviços gerais", text: "Ambientes limpos e organizados todos os dias.", tasks: ["Limpeza e conservação", "Copa e apoio", "Organização de áreas comuns"], photo: servicosGerais, alt: "Mão com luva segurando um borrifador de limpeza" },
  { name: "Logística e depósito", text: "Equipe para manter o estoque em ordem e o pedido em dia.", tasks: ["Recebimento e conferência", "Separação de pedidos", "Embalagem e expedição"], photo: deposito, alt: "Corredor de um depósito com mercadorias" },
  { name: "Carga e descarga", text: "Gente suficiente nos horários de maior movimento.", tasks: ["Carga e descarga de caminhões", "Movimentação de volumes", "Paletização"], photo: carga, alt: "Van de entregas carregada com caixas" },
  { name: "Motoristas e ajudantes", text: "Condução e entrega com o veículo da sua empresa.", tasks: ["Motoristas por categoria de CNH", "Ajudantes de entrega", "Rotas fixas"], photo: caminhao, alt: "Caminhão branco em uma estrada" },
];
export const serviceOptions = [...outsourcingServices.map((s) => s.name), "Outra função"];
export const scheduleOptions = ["Segunda a sexta", "Segunda a sábado", "Escala 12x36", "Outra escala", "Ainda não sei"];
export const startOptions = ["O quanto antes", "Em até 30 dias", "De 1 a 3 meses", "Só pesquisando"];
