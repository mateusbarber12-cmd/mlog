"use client";
import { useEffect } from "react";
import { markRead } from "./actions";

/** Marca como lidos ao abrir a página. */
export function MarkRead() {
  useEffect(() => { void markRead(); }, []);
  return null;
}
