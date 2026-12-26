/** Conteúdo e opções da página de terceirização. As opções do formulário são gravadas com estes nomes. */
import type { StaticImageData } from "next/image";
import motorista from "@/assets/motorista.jpg";
import conferente from "@/assets/conferente.jpg";
import acesso from "@/assets/controle-acesso.jpg";
import deposito from "@/assets/auxiliar-deposito.jpg";
import empilhadeira from "@/assets/empilhadeira.jpg";
import servicosGerais from "@/assets/auxiliar-servicos-gerais.jpg";

export const outsourcingServices: { name: string; tasks: string[]; photo: StaticImageData; alt: string }[] = [
  { name: "Auxiliar de depósito", tasks: ["Carga e descarga", "Separação de pedidos", "Organização do estoque"], photo: deposito, alt: "Auxiliar de depósito com uniforme da Mlog segurando uma caixa" },
  { name: "Operador de empilhadeira", tasks: ["Movimentação de paletes", "Abastecimento de prateleiras", "Carga e descarga de caminhões"], photo: empilhadeira, alt: "Operador com capacete da Mlog em uma empilhadeira" },
  { name: "Conferente", tasks: ["Conferência de entrada e saída", "Contagem de estoque", "Conferência de notas e volumes"], photo: conferente, alt: "Conferente com uniforme da Mlog, prancheta e leitor de código" },
  { name: "Controlador de acesso", tasks: ["Recepção e identificação de visitantes", "Registro de entrada e saída", "Controle de veículos e entregas"], photo: acesso, alt: "Controlador de acesso com uniforme da Mlog na recepção de uma empresa" },
  { name: "Auxiliar de serviços gerais", tasks: ["Limpeza e conservação", "Organização de áreas comuns", "Apoio na rotina"], photo: servicosGerais, alt: "Profissional de serviços gerais com uniforme da Mlog e carrinho de limpeza" },
  { name: "Motorista", tasks: ["Entregas e coletas", "Rotas fixas", "Condução do veículo da sua empresa"], photo: motorista, alt: "Motorista com uniforme da Mlog ao lado de um caminhão branco" },
];
export const serviceOptions = [...outsourcingServices.map((s) => s.name), "Outra função"];
export const scheduleOptions = ["Segunda a sexta", "Segunda a sábado", "Escala 12x36", "Outra escala", "Ainda não sei"];
export const startOptions = ["O quanto antes", "Em até 30 dias", "De 1 a 3 meses", "Só pesquisando"];
