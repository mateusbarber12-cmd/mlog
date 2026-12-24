import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/localhost|127\.0\.0\.1/.test(url)) throw new Error("Os testes só rodam no Supabase local.");
const db = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const password = "senha-teste-123";

async function user(role?: string) {
  const email = `${role ?? "sem-perfil"}-${crypto.randomUUID()}@teste.local`;
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Pessoa de teste" } });
  if (error) throw error;
  if (role) expect((await db.from("staff_roles").insert({ user_id: data.user.id, role })).error).toBeNull();
  return email;
}
async function login(page: Page, email: string, pass = password) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("páginas públicas abrem sem erro, sem rolagem lateral e sem link quebrado", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const seen = new Set(["/"]);
  for (const path of seen) {
    expect((await request.get(path)).status(), path).toBe(200);
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    for (const h of await page.locator("a[href^='/']").evaluateAll((a) => a.map((x) => x.getAttribute("href")!))) seen.add(h);
  }
  expect(seen.size).toBeGreaterThan(8);
  expect(errors).toEqual([]);
});

test("contato do site chega ao painel e muda de situação", async ({ page }) => {
  const company = `Transporte Teste ${crypto.randomUUID().slice(0, 8)}`;
  await page.goto("/contato?perfil=empresa");
  await page.getByRole("button", { name: "Enviar contato" }).click();
  await expect(page.getByText("Informe seu nome.")).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill("Pessoa de teste");
  await page.getByLabel("Empresa", { exact: true }).fill(company);
  await page.getByLabel("Telefone com DDD").fill("(71) 99999-0000");
  await page.getByLabel("E-mail").fill(`${crypto.randomUUID()}@teste.local`);
  await page.getByRole("button", { name: "Enviar contato" }).click();
  await expect(page.getByText("Recebemos seu contato")).toBeVisible();
  await login(page, await user("operations"));
  await page.getByRole("link", { name: /Contatos/ }).click();
  const card = page.getByRole("listitem").filter({ hasText: company });
  await expect(card).toContainText("(71) 99999-0000");
  await card.getByRole("button", { name: "Iniciar atendimento" }).click();
  await expect(card).toHaveCount(0);
  await page.getByRole("link", { name: "Em atendimento" }).click();
  await expect(card).toBeVisible();
});

test("cada perfil vê só o que pode", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/login/);
  await login(page, await user(), "errada");
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  await login(page, await user());
  await expect(page).toHaveURL(/conta/);
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, await user("operations"));
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("Receita de taxas MLOG")).toHaveCount(0);
  await page.context().clearCookies();
  await login(page, await user("finance"));
  await expect(page.getByText("Receita de taxas MLOG")).toBeVisible();
  await page.goto("/admin/contatos");
  await expect(page).toHaveURL(/\/admin$/);
});

test("recuperação de senha pelo e-mail", async ({ page, request }) => {
  const email = await user("admin");
  await page.goto("/recuperar-senha");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByText("o link chegará")).toBeVisible();
  let id = "";
  await expect.poll(async () => {
    const r = await (await request.get(`http://127.0.0.1:54324/api/v1/search?query=to:${email}`)).json();
    return (id = r.messages[0]?.ID ?? "");
  }).not.toBe("");
  const mail = await (await request.get(`http://127.0.0.1:54324/api/v1/message/${id}`)).json();
  const link = mail.HTML.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&");
  await page.goto(link);
  await page.getByLabel("Nova senha").fill("nova-senha-456");
  await page.getByLabel("Repita a senha").fill("nova-senha-456");
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.goto(link);
  await expect(page.getByText("Este link expirou")).toBeVisible();
});

test("administrador configura regras e simula o valor", async ({ page }) => {
  await login(page, await user("admin"));
  await page.getByRole("link", { name: "Regras" }).click();
  const sim = page.locator("section").filter({ has: page.getByRole("heading", { name: "Simular um serviço" }) });
  await sim.getByLabel(/Valor por diária/).fill("500,00");
  await sim.getByRole("button", { name: "Simular" }).click();
  await expect(sim.getByText("R$ 550,00")).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: "Padrão para todas" }).getByRole("button", { name: "Encerrar" }).click();
  await expect(page.getByText("Esta é a única taxa padrão.")).toBeVisible();

  // Tipo de veículo próprio deste teste, para não interferir em outros.
  const type = `Teste ${crypto.randomUUID().slice(0, 8)}`;
  await page.getByRole("link", { name: "Modalidades, veículos e regiões" }).click();
  await page.getByLabel("Novo tipo de veículo").fill(type);
  await page.getByRole("button", { name: "Adicionar tipo" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: type })).toContainText("Ativo");

  await page.getByRole("link", { name: "Taxas" }).click();
  const fee = page.locator("section").filter({ has: page.getByRole("heading", { name: "Nova taxa" }) });
  await fee.getByLabel("Percentual (%)").fill("12,5");
  await fee.getByLabel("Tipo de veículo").selectOption(type);
  await fee.getByRole("button", { name: "Criar taxa" }).click();
  const rule = page.getByRole("listitem").filter({ hasText: type });
  await expect(rule).toContainText("12,5%");

  await page.getByRole("link", { name: "Valores mínimos" }).click();
  await page.getByLabel(/Mínimo por diária/).fill("600");
  await page.getByLabel("Tipo de veículo").selectOption(type);
  await page.getByRole("button", { name: "Criar valor mínimo" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: type })).toContainText("R$ 600,00");

  await page.getByRole("link", { name: "Taxas" }).click();
  await sim.getByLabel(/Valor por diária/).fill("500,00");
  await sim.getByLabel("Tipo de veículo").selectOption(type);
  await sim.getByRole("button", { name: "Simular" }).click();
  await expect(sim.getByText("R$ 562,50")).toBeVisible();
  await expect(sim.getByText("Abaixo do valor mínimo")).toBeVisible();
  await rule.getByRole("button", { name: "Encerrar" }).click();
  await expect(rule.getByRole("button", { name: "Encerrar" })).toHaveCount(0);

  await page.getByRole("link", { name: "Condições" }).click();
  await page.getByLabel("Multa após o prazo (%)").first().fill("150");
  await page.getByRole("button", { name: "Salvar condições" }).click();
  await expect(page.getByText("Informe um percentual de 0 a 100.")).toBeVisible();
  await page.getByLabel("Multa após o prazo (%)").first().fill("0");
  await page.getByRole("button", { name: "Salvar condições" }).click();
  await expect(page.getByText("Condições salvas.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Multa após o prazo (%)").first()).toHaveValue("0");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("operação e financeiro não alteram regras", async ({ page }) => {
  await login(page, await user("finance"));
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.goto("/admin/configuracoes");
  await expect(page).toHaveURL(/\/admin$/);
});
