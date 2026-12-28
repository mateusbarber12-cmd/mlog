"use client";
import { useRef, useState, useTransition } from "react";
import { savePhoto } from "./actions";

const SIZE = 400;
/** Corta em quadrado e reduz no próprio aparelho. Refazer a imagem também remove o local gravado pela câmera. */
async function shrink(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h), canvas = document.createElement("canvas");
    if (side < 200) throw new Error("small");
    canvas.width = canvas.height = SIZE;
    // Em foto em pé, o rosto costuma ficar mais para cima.
    canvas.getContext("2d")!.drawImage(img, (w - side) / 2, (h - side) * 0.35, side, side, 0, 0, SIZE, SIZE);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}

export function PhotoForm({ current, has }: { current: React.ReactNode; has: boolean }) {
  const [preview, setPreview] = useState<string>(), [message, setMessage] = useState<{ error?: string; ok?: string }>({}), [pending, start] = useTransition(), input = useRef<HTMLInputElement>(null);
  async function pick(file?: File) {
    if (!file) return;
    setMessage({});
    try { setPreview(await shrink(file)); } catch (e) { setPreview(undefined); setMessage({ error: e instanceof Error && e.message === "small" ? "A foto é pequena demais. Escolha outra maior." : "Não foi possível abrir esta foto. Escolha outra, em JPG ou PNG." }); }
  }
  const save = () => start(async () => { try { setMessage(await savePhoto(preview!.split(",")[1])); } catch { setMessage({ error: "O envio falhou. Confira sua conexão e tente de novo." }); } });
  return (
    <div className="flex flex-col items-center gap-5 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- prévia gerada no aparelho */}
      {preview ? <img src={preview} alt="Prévia da sua foto" className="size-40 rounded-full object-cover" /> : current}
      <input ref={input} id="photo" type="file" accept="image/*" aria-label="Escolher foto" className="sr-only" tabIndex={-1} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      <div className="flex flex-wrap justify-center gap-3">
        {preview && <button type="button" onClick={save} disabled={pending} className="btn-main disabled:opacity-60">{pending ? "Aguarde…" : "Salvar foto"}</button>}
        <button type="button" onClick={() => input.current?.click()} disabled={pending} className={preview ? "btn-line" : "btn-main"}>{preview ? "Escolher outra" : has ? "Trocar foto" : "Tirar ou escolher foto"}</button>
      </div>
      <p role="status" className="font-medium empty:hidden">{message.ok}</p>
      {message.error && <p role="alert" className="font-medium text-red-800">{message.error}</p>}
    </div>
  );
}
