export const serviceStatus: Record<string, string> = { available: "Disponível", negotiating: "Em negociação", professional_selected: "Profissional selecionado", awaiting_pickup: "Aguardando coleta", in_progress: "Em andamento", delivered: "Entregue", awaiting_payment: "Aguardando pagamento", paid: "Pago", cancelled: "Cancelado" };

/** Na diária não há coleta nem entrega de carga, então os nomes das etapas mudam. */
const daily: Record<string, string> = { awaiting_pickup: "Aguardando início", delivered: "Concluído, falta confirmar" };
export const statusLabel = (status: string, unit?: string) => (unit === "per_day" && daily[status]) || serviceStatus[status];
