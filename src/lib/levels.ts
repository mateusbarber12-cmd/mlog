/** Níveis do profissional, a partir dos pontos. São só reconhecimento: não mudam taxa nem valor. */
export const levels = [{ name: "Novo na rota", from: 0 }, { name: "Na estrada", from: 100 }, { name: "Rodado", from: 300 }, { name: "Referência Mlog", from: 700 }] as const;
export function levelOf(points: number) {
  const i = levels.findLastIndex((l) => points >= l.from), next = levels[i + 1];
  return { name: levels[i].name, next, progress: next ? Math.round(((points - levels[i].from) / (next.from - levels[i].from)) * 100) : 100 };
}
