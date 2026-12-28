"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SEEN } from "../../bem-vindo/seen";

/** No aplicativo instalado, a primeira abertura começa pela apresentação. No navegador, nada muda. */
export function FirstRun() {
  const router = useRouter();
  useEffect(() => {
    let seen = true;
    try { seen = localStorage.getItem(SEEN) === "1"; } catch { /* sem armazenamento, vai direto ao login */ }
    if (!seen && matchMedia("(display-mode: standalone)").matches) router.replace("/bem-vindo");
  }, [router]);
  return null;
}
