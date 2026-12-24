import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getAccount } from "@/lib/auth";
import { signOut } from "../(auth)/actions";

export default async function Page() {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.active && account.roles.length) redirect("/admin");
  return (
    <main className="wrap max-w-xl py-16">
      <Logo />
      <h1 className="mt-10 text-4xl">{account.active ? "Sua área ainda não está liberada" : "Acesso suspenso"}</h1>
      <p className="mt-4 text-lg">{account.active ? "Sua conta existe, mas ainda não tem um perfil de acesso. Fale com a MLOG." : "Fale com a MLOG para saber mais."}</p>
      <form action={signOut} className="mt-8"><button className="btn-dark">Sair</button></form>
    </main>
  );
}
