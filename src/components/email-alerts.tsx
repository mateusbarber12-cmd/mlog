import { ActionForm } from "@/components/action-form";
import { setEmailAlerts } from "@/lib/alert-actions";
import { getAccount } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Liga e desliga os avisos por e-mail da própria conta. */
export async function EmailAlerts({ children }: { children: React.ReactNode }) {
  const db = await createClient();
  const [account, user] = await Promise.all([getAccount(), db.auth.getUser()]);
  if (!account || !user.data.user) return null;
  const { data, error } = await db.from("profiles").select("email_alerts").eq("id", user.data.user.id).single();
  if (error) throw error;
  const on = data.email_alerts as boolean;
  return (
    <section aria-label="Avisos por e-mail" className="mt-4 bg-white p-5">
      <h2 className="text-xl">Avisos por e-mail: {on ? "ligados" : "desligados"}</h2>
      <p className="mt-2 text-muted">{children} {on ? "Eles vão para" : "Eles iriam para"} <span className="break-all">{account.email}</span>.</p>
      <ActionForm action={setEmailAlerts} button={on ? "Desligar e-mails" : "Ligar e-mails"} tone="btn-line" className="hidden"><input type="hidden" name="on" value={on ? "" : "1"} /></ActionForm>
    </section>
  );
}
