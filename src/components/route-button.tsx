"use client";
import { Navigation } from "lucide-react";
import { useState } from "react";
import { Modal } from "./modal";

/** Abre a rota no aplicativo que a pessoa preferir. */
export function RouteButton({ label, places, className }: { label: string; places: { name: string; address: string }[]; className: string }) {
  const [open, setOpen] = useState(false);
  const link = (href: string, text: string, tone: string, name: string) => <a href={href} target="_blank" rel="noopener noreferrer" aria-label={`${name}: abrir no ${text}`} className={`${tone} justify-center`}>{text}</a>;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><Navigation aria-hidden className="size-6 text-brand-dark" strokeWidth={1.8} />{label}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={label}>
        <ul className="mt-4 divide-y divide-line">{places.map((p) => { const q = encodeURIComponent(p.address); return (
          <li key={p.address} className="py-4"><p className="break-words font-medium">{p.name}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">{link(`https://waze.com/ul?q=${q}&navigate=yes`, "Waze", "btn-main", p.name)}{link(`https://www.google.com/maps/dir/?api=1&destination=${q}`, "Google Maps", "btn-line", p.name)}</div></li>); })}</ul>
      </Modal>
    </>
  );
}
