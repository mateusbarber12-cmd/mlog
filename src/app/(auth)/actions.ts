"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccount } from "@/lib/auth";
import { removePush } from "@/lib/push-actions";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; sent?: boolean; unconfirmed?: boolean; email?: string; setup?: { id: string; qr: string; secret: string } };

const weak = (p: string) => p.length < 10 || !/[a-z]/i.test(p) || !/\d/.test(p);
const weakText = "Use pelo menos 10 caracteres, com letras e números.";

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = String(form.get("email") ?? "").trim(), password = String(form.get("password") ?? "");
  const supabase = await createClient(), cpf = typed.includes("@") ? "" : typed.replace(/\D/g, "");
  let email = typed;
  // Com CPF, o banco confere a senha e só então diz qual é o e-mail da conta.
  if (cpf) {
    const { data, error } = await supabase.rpc("cpf_sign_in", { p_cpf: cpf, p_password: password });
    if (error) return { error: error.message === "too_many_attempts" ? "Muitas tentativas. Aguarde 15 minutos ou entre com o e-mail." : "Não foi possível entrar agora. Tente de novo em instantes.", email: typed };
    if (!data) return { error: "CPF ou senha incorretos. Se ainda não terminou o cadastro, entre com o e-mail.", email: typed };
    email = data as string;
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429) return { error: "Muitas tentativas. Aguarde alguns minutos.", email };
    if (error.code === "email_not_confirmed") return { error: "Confirme seu e-mail pelo link que enviamos antes de entrar.", email, unconfirmed: true };
    if (error.code === "invalid_credentials" || error.code === "validation_failed") return { error: "CPF, e-mail ou senha incorretos.", email };
    return { error: "Não foi possível entrar agora. Tente de novo em instantes.", email };
  }
  redirect("/admin");
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (name.length < 2 || name.length > 120) return { error: "Informe seu nome.", email };
  if (!z.email().safeParse(email).success) return { error: "Informe um e-mail válido.", email };
  if (weak(password)) return { error: weakText, email };
  if (form.get("privacy") !== "on") return { error: "Confirme que leu o aviso de privacidade.", email };
  const { error } = await (await createClient()).auth.signUp({
    email, password, options: { data: { full_name: name, perfil: ["empresa", "transportador"].find((x) => x === form.get("perfil")) ?? "profissional", privacy_read_at: new Date().toISOString() } },
  });
  if (error?.status === 429) return { error: "Muitas tentativas. Aguarde alguns minutos.", email };
  if (error && error.code !== "user_already_exists") {
    console.error("signup", error.code);
    return { error: "Não foi possível criar a conta agora. Tente de novo em instantes.", email };
  }
  return { sent: true, email }; // mesma resposta exista ou não a conta
}

export async function resendConfirmation(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.email().safeParse(String(form.get("email") ?? "").trim());
  if (!parsed.success) return { error: "Informe um e-mail válido." };
  const { error } = await (await createClient()).auth.resend({ type: "signup", email: parsed.data });
  if (error?.status === 429) return { error: "Aguarde um minuto antes de pedir outro e-mail." };
  if (error) console.error("resend", error.code);
  return { sent: true }; // mesma resposta exista ou não a conta
}

export async function signOut() {
  await removePush(); // o aparelho deixa de receber avisos desta conta
  await (await createClient()).auth.signOut();
  redirect("/login");
}

export async function requestReset(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = String(form.get("email") ?? "").trim(), cpf = typed.includes("@") ? "" : typed.replace(/\D/g, "");
  // Com CPF, o próprio banco pede o e-mail de recuperação. O endereço nunca volta para o site.
  if (cpf) {
    const { error } = await (await createClient()).rpc("cpf_recover", { p_cpf: cpf });
    if (error?.message === "invalid_cpf") return { error: "Informe os 11 números do CPF ou o e-mail.", email: typed };
    if (error?.message === "too_many_attempts") return { error: "Muitos pedidos. Aguarde uma hora ou use o e-mail.", email: typed };
    if (error) { console.error("cpf_recover", error.code, error.message); return { error: "Não foi possível usar o CPF agora. Informe o e-mail da conta.", email: typed }; }
    return { sent: true };
  }
  const parsed = z.email().safeParse(typed);
  if (!parsed.success) return { error: "Informe o CPF ou um e-mail válido.", email: typed };
  const { error } = await (await createClient()).auth.resetPasswordForEmail(parsed.data);
  if (error) console.error("reset", error.code);
  return { sent: true }; // mesma resposta exista ou não a conta
}

export async function setPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const password = String(form.get("password") ?? "");
  if (weak(password)) return { error: weakText };
  if (password !== form.get("confirm")) return { error: "As senhas não são iguais." };
  const { error } = await (await createClient()).auth.updateUser({ password });
  if (error?.code === "insufficient_aal") redirect("/verificar?volta=senha");
  if (error) return { error: error.code === "same_password" ? "Escolha uma senha diferente da atual." : "O link expirou. Peça um novo em “Esqueci minha senha”." };
  redirect("/admin");
}

/** Cria o código QR da segunda etapa. Tentativas não concluídas são apagadas antes. */
export async function startTwoSteps(): Promise<AuthState> {
  if (!(await getAccount())?.roles.length) redirect("/login");
  const { mfa } = (await createClient()).auth;
  const { data: factors, error: listError } = await mfa.listFactors();
  if (listError) return { error: "Não foi possível continuar. Tente de novo em instantes." };
  if (factors.totp.length) redirect("/verificar");
  for (const f of factors.all) await mfa.unenroll({ factorId: f.id });
  const { data, error } = await mfa.enroll({ factorType: "totp", issuer: "MLOG", friendlyName: "Aplicativo" });
  if (error) { console.error("mfa", error.code); return { error: "Não foi possível criar o código. Tente de novo em instantes." }; }
  return { setup: { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret } };
}

export async function verifyTwoSteps(_: AuthState, form: FormData): Promise<AuthState> {
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Informe os 6 números do aplicativo." };
  const { mfa } = (await createClient()).auth;
  const { data } = await mfa.listFactors();
  const factorId = data?.totp[0]?.id ?? data?.all.find((f) => f.id === form.get("factor"))?.id;
  if (!factorId) redirect("/verificar");
  const { error } = await mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: error.status === 429 ? "Muitas tentativas. Aguarde um minuto." : "Código incorreto ou vencido. Use o que aparece agora no aplicativo." };
  redirect(form.get("volta") === "senha" ? "/nova-senha" : "/admin");
}
