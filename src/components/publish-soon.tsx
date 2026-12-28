import Link from "next/link";

/** Aviso no lugar da publicação enquanto a Mlog não pode receber depósitos. */
export const PublishSoon = () => (
  <div role="note" className="mt-5 rounded-2xl border border-[#f3c9a6] bg-peach p-6">
    <h2 className="text-xl!">Contratações em breve</h2>
    <p className="mt-2 max-w-3xl">Seu cadastro está aprovado. A publicação de serviços abre quando o parceiro financeiro que vai receber e guardar os depósitos estiver ligado à Mlog. Não faça nenhum depósito por enquanto.</p>
    <Link href="/conta/simulador" className="btn-line mt-5">Simular custo</Link>
  </div>
);
