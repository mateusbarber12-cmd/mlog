/** Conteúdo e opções da página de terceirização. As opções do formulário são gravadas com estes nomes. */
import type { StaticImageData } from "next/image";
import caminhao from "@/assets/caminhao.jpg";
import conferente from "@/assets/conferente.jpg";
import acesso from "@/assets/controle-acesso.jpg";
import deposito from "@/assets/deposito.jpg";
import empilhadeira from "@/assets/empilhadeira.jpg";
import servicosGerais from "@/assets/servicos-gerais.jpg";

export const outsourcingServices: { name: string; tasks: string[]; photo: StaticImageData; alt: string }[] = [
  { name: "Auxiliar de depósito", tasks: ["Carga e descarga", "Separação de pedidos", "Organização do estoque"], photo: deposito, alt: "Corredor de um depósito com mercadorias" },
  { name: "Operador de empilhadeira", tasks: ["Movimentação de paletes", "Abastecimento de prateleiras", "Carga e descarga de caminhões"], photo: empilhadeira, alt: "Empilhadeira ao lado de prateleiras em um depósito" },
  { name: "Conferente", tasks: ["Conferência de entrada e saída", "Contagem de estoque", "Conferência de notas e volumes"], photo: conferente, alt: "Profissionais com uniforme da Mlog, um com prancheta e outro com leitor de código" },
  { name: "Controlador de acesso", tasks: ["Recepção e identificação de visitantes", "Registro de entrada e saída", "Controle de veículos e entregas"], photo: acesso, alt: "Corredor de entrada de um escritório com portas de vidro" },
  { name: "Auxiliar de serviços gerais", tasks: ["Limpeza e conservação", "Organização de áreas comuns", "Apoio na rotina"], photo: servicosGerais, alt: "Mão com luva segurando um borrifador de limpeza" },
  { name: "Motorista", tasks: ["Entregas e coletas", "Rotas fixas", "Condução do veículo da sua empresa"], photo: caminhao, alt: "Caminhão branco em uma estrada" },
];
export const serviceOptions = [...outsourcingServices.map((s) => s.name), "Outra função"];
export const scheduleOptions = ["Segunda a sexta", "Segunda a sábado", "Escala 12x36", "Outra escala", "Ainda não sei"];
export const startOptions = ["O quanto antes", "Em até 30 dias", "De 1 a 3 meses", "Só pesquisando"];
