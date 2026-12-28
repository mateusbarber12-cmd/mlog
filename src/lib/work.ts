export type Work = { days: number; trips: number };
/** "12 diárias e 3 viagens ou cargas feitas" */
export const workText = ({ days, trips }: Work) => {
  const d = `${days} ${days === 1 ? "diária feita" : "diárias feitas"}`;
  return trips ? `${d}, ${trips} ${trips === 1 ? "viagem ou carga" : "viagens ou cargas"}` : d;
};
