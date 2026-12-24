"use client";
export default function Failure() {
  return <main role="alert" className="mx-auto max-w-lg px-5 py-24"><h1 className="text-3xl">Não foi possível carregar esta página</h1><p className="mt-3 text-lg">Tente de novo em instantes. Se continuar, fale com a MLOG.</p><button className="btn-dark mt-6" onClick={() => window.location.reload()}>Tentar de novo</button></main>;
}
