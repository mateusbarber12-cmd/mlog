"use client";
export default function AdminError() {
  return (
    <div role="alert" className="mx-auto max-w-lg bg-white p-8">
      <h1 className="text-2xl">Não foi possível carregar esta página</h1>
      <p className="mt-3">Os dados não foram alterados.</p>
      <button className="btn-dark mt-6" onClick={() => window.location.reload()}>Tentar de novo</button>
    </div>
  );
}
