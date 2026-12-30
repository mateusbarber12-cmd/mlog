import Image from "next/image";
import Link from "next/link";
import motorista from "@/assets/motorista.jpg";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="site auth grid min-h-dvh bg-[#0c2a46] max-md:grid-rows-[auto_1fr] md:grid-cols-2 md:bg-white">
      <div className="auth-photo relative isolate h-[34dvh] max-h-72 min-h-40 overflow-hidden md:max-h-none bg-[#0c2a46] md:h-auto">
        <Image src={motorista} alt="" fill priority sizes="(min-width: 48rem) 50vw, 100vw" className="-z-10 object-cover object-[50%_20%]" />
        <span aria-hidden className="auth-shade absolute inset-0 -z-10 bg-linear-to-t from-[#0c2a46] from-10% via-[#0c2a46]/35 to-transparent" />
        <Link href="/" className="auth-logo absolute inset-x-0 bottom-11 flex justify-center px-6 md:bottom-16"><Logo dark className="h-12 md:h-28" /></Link>
      </div>
      <div className="auth-sheet relative -mt-7 flex flex-col rounded-t-[1.75rem] bg-white px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-7 sm:px-12 md:mt-0 md:justify-center md:rounded-none md:py-10">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col md:flex-none">
          {children}
          <Link href="/" className="web-only flex min-h-11 items-center justify-center text-sm text-muted">Voltar ao site</Link>
        </div>
      </div>
    </main>
  );
}
