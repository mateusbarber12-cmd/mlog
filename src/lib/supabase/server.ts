import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { authFetch } from "./auth-fetch";

/** Cliente com a sessão do usuário: toda consulta passa pelas regras de acesso do banco. */
export async function createClient() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { fetch: authFetch(await headers()) },
      cookies: {
        getAll: () => store.getAll(),
        setAll(list) {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // Componentes de servidor não gravam cookies; o proxy renova a sessão.
          }
        },
      },
    },
  );
}
