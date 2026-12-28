import { dateTime, day, money } from "./format";

/** Categorias de sinistro e infração. As chaves são as mesmas conferidas no banco. */
export const claims = {
  traffic: ["Acidente de trânsito", "Batida, tombamento ou atropelamento na rua ou na estrada."],
  yard: ["Dano em pátio ou manobra", "Veículo bateu em portão, doca, pilar ou outro veículo parado."],
  cargo: ["Avaria ou perda de carga", "Mercadoria quebrada, molhada, tombada ou faltando."],
  theft: ["Roubo ou furto", "Levaram o veículo, a carga ou algum equipamento."],
  fire: ["Incêndio", "Fogo no veículo, no baú ou na carga."],
  person: ["Acidente de trabalho", "Alguém se machucou na carga, na descarga ou no local."],
  other: ["Outro sinistro", "Não se encaixa nas opções acima."],
} as const;
export const fines = {
  speed: ["Excesso de velocidade", "Radar ou lombada eletrônica."],
  parking: ["Parada ou estacionamento", "Local proibido, fila dupla ou sem cartão."],
  weight: ["Excesso de peso ou restrição", "Balança, horário ou via proibida para o veículo."],
  phone: ["Celular ao volante", "Uso do aparelho enquanto dirigia."],
  belt: ["Sem cinto de segurança", "Motorista ou passageiro."],
  documents: ["Documento ou equipamento", "Licenciamento, CNH, pneu, farol ou tacógrafo."],
  other: ["Outra infração", "Não se encaixa nas opções acima."],
} as const;
export const problems = {
  absent: ["Cliente ausente ou fechado", "Ninguém para receber no local."],
  refused: ["Cliente recusou", "Recusou toda a entrega ou parte dela."],
  address: ["Endereço errado", "Não existe, está incompleto ou não foi encontrado."],
  missing: ["Falta ou troca de volume", "A quantidade ou o produto não bate com a nota."],
  waiting: ["Espera na coleta ou descarga", "Fila ou demora para carregar ou descarregar."],
  breakdown: ["Veículo quebrou", "Pneu, motor ou outro defeito no caminho."],
  blocked: ["Trânsito ou via bloqueada", "Atraso por acidente, obra ou interdição."],
  other: ["Outro problema", "Não se encaixa nas opções acima."],
} as const;
export const kinds = { claim: "Sinistro", fine: "Infração", other: "Ocorrência" } as const;
export type Incident = { kind: keyof typeof kinds; category: string | null; severity: string; happened_at: string | null; place: string | null; injured: boolean | null; police_report: string | null; fine_number: string | null; amount_cents: number | null; due_on: string | null };

const names = (o: Record<string, readonly [string, string]>, k: string | null) => (k && o[k]?.[0]) || "";
export const incidentTitle = (i: Incident) => i.kind === "other" ? i.category ? `Na rota: ${names(problems, i.category).toLowerCase()}` : `Ocorrência de gravidade ${{ low: "baixa", medium: "média", high: "alta" }[i.severity] ?? i.severity}` : `${kinds[i.kind]}: ${names(i.kind === "claim" ? claims : fines, i.category).toLowerCase()}`;
export const incidentRows = (i: Incident): [string, string][] => ([
  ["Quando", i.happened_at && dateTime(i.happened_at)], ["Onde", i.place], ["Alguém ferido", i.injured === null ? null : i.injured ? "Sim" : "Não"], ["Boletim de ocorrência", i.police_report],
  ["Auto de infração", i.fine_number], [i.kind === "fine" ? "Valor da multa" : "Prejuízo estimado", i.amount_cents && money(i.amount_cents)], ["Prazo para defesa", i.due_on && day(i.due_on)],
] as [string, string | null | 0][]).filter((r): r is [string, string] => !!r[1]);
