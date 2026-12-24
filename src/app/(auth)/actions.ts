"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; sent?: boolean; email?: string };

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get("email") ?? "").trim();
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error) {
    if (error.status === 429) return { error: "Muitas tentativas. Aguarde alguns minutos.", email };
    if (error.code === "invalid_credentials" || error.code === "validation_failed") return { error: "E-mail ou senha incorretos.", email };
    return { error: "Não foi possível entrar agora. Tente de novo em instantes.", email };
  }
  redirect("/admin");
}

export async function signOut() {
  await (await createClient()).auth.signOut();
  redirect("/login");
}

export async function requestReset(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.email().safeParse(String(form.get("email") ?? "").trim());
  if (!parsed.success) return { error: "Informe um e-mail válido." };
  const { error } = await (await createClient()).auth.resetPasswordForEmail(parsed.data);
  if (error) console.error("reset", error.code);
  return { sent: true }; // mesma resposta exista ou não a conta
}

export async function setPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) return { error: "Use pelo menos 10 caracteres, com letras e números." };
  if (password !== form.get("confirm")) return { error: "As senhas não são iguais." };
  const { error } = await (await createClient()).auth.updateUser({ password });
  if (error) return { error: error.code === "same_password" ? "Escolha uma senha diferente da atual." : "O link expirou. Peça um novo em “Esqueci minha senha”." };
  redirect("/admin");
}
