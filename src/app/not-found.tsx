import Link from "next/link";

export default function NotFound() {
  return <main className="mx-auto max-w-lg px-5 py-24"><h1 className="text-4xl">Página não encontrada</h1><p className="mt-3 text-lg">O endereço mudou ou você não tem acesso a ele.</p><Link href="/" className="btn-dark mt-6">Ir para o início</Link></main>;
}
