import Link from "next/link";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="site auth grid min-h-dvh md:grid-cols-2">
      <div className="hidden items-center justify-center bg-peach p-12 md:flex"><Logo className="h-28" /></div>
      <div className="flex flex-col justify-center px-4 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="mb-10 inline-block md:hidden"><Logo /></Link>
          {children}
          <Link href="/" className="mt-8 inline-flex min-h-11 items-center underline">Voltar ao site</Link>
        </div>
      </div>
    </main>
  );
}
