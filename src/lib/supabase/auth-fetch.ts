/**
 * O site chama o login pelo servidor, então o Supabase veria todos com o mesmo endereço e limitaria todos juntos.
 * Com a chave de encaminhamento, só as chamadas de login levam o endereço de quem está acessando.
 * A chave nunca vai para consultas de dados: elas continuam com a sessão da pessoa.
 */
export function authFetch(incoming: Headers): typeof fetch {
  const key = process.env.SUPABASE_AUTH_FORWARD_KEY;
  const ip = incoming.get("x-real-ip") ?? incoming.get("x-forwarded-for")?.split(",")[0].trim();
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/`;
  if (!key || !ip) return fetch;
  return (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith(base)) return fetch(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    headers.set("apikey", key);
    headers.set("sb-forwarded-for", ip);
    if (headers.get("authorization") === `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}`) headers.delete("authorization");
    return fetch(input, { ...init, headers });
  };
}
