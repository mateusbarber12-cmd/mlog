/** Aparece na hora do toque, enquanto a tela carrega. */
export function ScreenSkeleton() {
  return (
    <div role="status" className="motion-safe:animate-pulse">
      <span className="sr-only">Carregando…</span>
      <div className="h-8 w-52 rounded-full bg-[#e6e8ea]" /><div className="mt-5 h-44 rounded-3xl bg-[#e6e8ea]" />
      <div className="mt-4 h-28 rounded-3xl bg-[#ebedef]" /><div className="mt-4 h-28 rounded-3xl bg-[#ebedef]" />
    </div>
  );
}
