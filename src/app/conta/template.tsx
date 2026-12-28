import { ViewTransition } from "react";

const slide = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" };
/** Desliza a tela para o lado ao trocar de aba. O topo e o menu ficam parados. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <ViewTransition enter={slide} exit={slide} default="none"><div>{children}</div></ViewTransition>;
}
