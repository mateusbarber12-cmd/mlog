"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { tabs } from "./tabs";

/** Troca de aba arrastando o dedo para o lado. Ignora carrosséis, campos e a borda da tela, que o iPhone usa para voltar. */
export function SwipeTabs({ children }: { children: React.ReactNode }) {
  const path = usePathname(), router = useRouter(), box = useRef<HTMLDivElement>(null), at = tabs.indexOf(path);
  useEffect(() => {
    const el = box.current;
    if (!el || at < 0) return;
    let from: { x: number; y: number; t: number; side?: boolean } | null = null;
    const move = (x: number, animate: boolean) => { el.style.transition = animate ? "transform .2s ease-out" : ""; el.style.transform = x ? `translateX(${x}px)` : ""; };
    const start = (e: TouchEvent) => {
      const t = e.touches[0], target = e.target as Element;
      from = e.touches.length > 1 || t.clientX < 28 || t.clientX > innerWidth - 28 || target.closest("[data-swipe], input, textarea, select, dialog, table") ? null : { x: t.clientX, y: t.clientY, t: e.timeStamp };
    };
    const drag = (e: TouchEvent) => {
      if (!from) return;
      const dx = e.touches[0].clientX - from.x, dy = e.touches[0].clientY - from.y;
      if (from.side === undefined && Math.hypot(dx, dy) > 12) { if (Math.abs(dx) < Math.abs(dy) * 1.5) { from = null; return; } from.side = true; }
      if (from.side) move(tabs[at + (dx < 0 ? 1 : -1)] ? dx * 0.4 : dx * 0.12, false);
    };
    const end = (e: TouchEvent) => {
      if (!from?.side) { from = null; return; }
      const dx = e.changedTouches[0].clientX - from.x, fast = e.timeStamp - from.t < 300, next = tabs[at + (dx < 0 ? 1 : -1)];
      from = null;
      move(0, true);
      if (next && Math.abs(dx) > (fast ? 50 : innerWidth * 0.28)) router.push(next, { transitionTypes: [dx < 0 ? "nav-forward" : "nav-back"] });
    };
    const cancel = () => { if (from?.side) move(0, true); from = null; };
    el.addEventListener("touchstart", start, { passive: true }); el.addEventListener("touchmove", drag, { passive: true }); el.addEventListener("touchend", end); el.addEventListener("touchcancel", cancel);
    return () => { el.removeEventListener("touchstart", start); el.removeEventListener("touchmove", drag); el.removeEventListener("touchend", end); el.removeEventListener("touchcancel", cancel); el.style.transform = ""; };
  }, [at, router]);
  return <div ref={box} className="min-h-[60dvh] [touch-action:pan-y_pinch-zoom]">{children}</div>;
}
